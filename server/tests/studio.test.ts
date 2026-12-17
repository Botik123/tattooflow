import request from 'supertest';
import express from 'express';
import bookingRoutes from '../src/routes/booking.routes';
import studioRoutes from '../src/routes/studio.routes';
import { prisma } from '../src/lib/prisma';
import {
  cleanupClients,
  cleanupMasters,
  cleanupSeats,
  createTestMaster,
  createTestSeat,
  slotOn,
} from './helpers';

const app = express();
app.use(express.json());
app.use('/api/bookings', bookingRoutes);
app.use('/api/studio', studioRoutes);

const asMaster = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Локальная дата YYYY-MM-DD для дня со смещением. */
const dateOn = (dayOffset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

describe('Studio API: отдельный рабочий процесс студии', () => {
  let master: Awaited<ReturnType<typeof createTestMaster>>;
  const phones: string[] = [];
  const workspaceIds: string[] = [];

  const newPhone = () => {
    const phone = `78${Date.now()}${Math.floor(Math.random() * 1000)}`;
    phones.push(phone);
    return phone;
  };

  const createBooking = (body: Record<string, unknown>) =>
    request(app)
      .post('/api/bookings')
      .set(asMaster(master.token))
      .send({
        clientName: 'Клиент Студии',
        clientPhone: newPhone(),
        price: 5000,
        depositAmount: 0,
        ...body,
      });

  beforeAll(async () => {
    master = await createTestMaster();
  });

  afterAll(async () => {
    await cleanupClients(phones);
    await cleanupMasters([master.masterId]);
    await cleanupSeats(workspaceIds);
    await prisma.$disconnect();
  });

  it('создаёт студию по умолчанию и сохраняет профиль и часы работы', async () => {
    const initial = await request(app).get('/api/studio').set(asMaster(master.token));

    expect(initial.status).toBe(200);
    expect(initial.body.studio.masterId).toBe(master.masterId);
    expect(initial.body.studio.name).toBe('Моя студия');
    expect(initial.body.studio.openAt).toBe('09:00');
    expect(initial.body.studio.closeAt).toBe('22:00');
    expect(initial.body.stats.bookingsCount).toBe(0);

    const updated = await request(app)
      .put('/api/studio')
      .set(asMaster(master.token))
      .send({
        name: 'Тату-студия «Игла»',
        address: 'ул. Тестовая, 1',
        description: 'Студия мастера',
        openAt: '10:00',
        closeAt: '19:00',
      });

    expect(updated.status).toBe(200);
    expect(updated.body.studio.name).toBe('Тату-студия «Игла»');
    expect(updated.body.studio.address).toBe('ул. Тестовая, 1');
    expect(updated.body.studio.openAt).toBe('10:00');
    expect(updated.body.studio.closeAt).toBe('19:00');

    const invalid = await request(app)
      .put('/api/studio')
      .set(asMaster(master.token))
      .send({ openAt: '20:00', closeAt: '10:00' });

    expect(invalid.status).toBe(400);

    // Возвращаем стандартные часы для остальных сценариев
    await request(app)
      .put('/api/studio')
      .set(asMaster(master.token))
      .send({ openAt: '09:00', closeAt: '22:00' });
  });

  it('создаёт студийную запись без кресла', async () => {
    const { startAt, endAt } = slotOn(10, 10, 120);

    const res = await createBooking({
      place: 'STUDIO',
      serviceName: 'Сеанс в студии',
      startAt,
      endAt,
    });

    expect(res.status).toBe(201);
    expect(res.body.booking.place).toBe('STUDIO');
    expect(res.body.booking.seatId).toBeNull();
    expect(res.body.booking.seatName).toBeNull();
  });

  it('не позволяет привязать студийную запись к креслу коворкинга', async () => {
    const seat = await createTestSeat('Кресло для студии');
    workspaceIds.push(seat.workspaceId);
    const { startAt, endAt } = slotOn(11, 10, 120);

    const res = await createBooking({
      place: 'STUDIO',
      seatId: seat.id,
      startAt,
      endAt,
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('студии');
  });

  it('не позволяет создать запись в коворкинге без кресла', async () => {
    const { startAt, endAt } = slotOn(12, 10, 120);

    const res = await createBooking({
      place: 'COWORKING',
      startAt,
      endAt,
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('кресло');
  });

  it('проверяет часы работы студии для студийного сеанса', async () => {
    await request(app)
      .put('/api/studio')
      .set(asMaster(master.token))
      .send({ openAt: '10:00', closeAt: '18:00' });

    const early = slotOn(13, 9, 60);
    const earlyRes = await createBooking({
      place: 'STUDIO',
      startAt: early.startAt,
      endAt: early.endAt,
    });
    expect(earlyRes.status).toBe(400);
    expect(earlyRes.body.error).toContain('Студия работает');

    const inside = slotOn(13, 11, 120);
    const insideRes = await createBooking({
      place: 'STUDIO',
      startAt: inside.startAt,
      endAt: inside.endAt,
    });
    expect(insideRes.status).toBe(201);

    await request(app)
      .put('/api/studio')
      .set(asMaster(master.token))
      .send({ openAt: '09:00', closeAt: '22:00' });
  });

  it('разделяет записи студии и коворкинга фильтром place', async () => {
    const seat = await createTestSeat('Кресло для фильтра');
    workspaceIds.push(seat.workspaceId);

    const studioSlot = slotOn(14, 10, 120);
    const coworkingSlot = slotOn(14, 14, 120);

    const studioRes = await createBooking({
      place: 'STUDIO',
      startAt: studioSlot.startAt,
      endAt: studioSlot.endAt,
    });
    expect(studioRes.status).toBe(201);

    const coworkingRes = await createBooking({
      place: 'COWORKING',
      seatId: seat.id,
      startAt: coworkingSlot.startAt,
      endAt: coworkingSlot.endAt,
    });
    expect(coworkingRes.status).toBe(201);
    expect(coworkingRes.body.booking.place).toBe('COWORKING');
    expect(coworkingRes.body.booking.seatId).toBe(seat.id);

    const studioList = await request(app)
      .get('/api/bookings?place=STUDIO')
      .set(asMaster(master.token));
    expect(studioList.status).toBe(200);
    expect(studioList.body.length).toBeGreaterThan(0);
    expect(studioList.body.every((b: { place: string }) => b.place === 'STUDIO')).toBe(true);

    const coworkingList = await request(app)
      .get('/api/bookings?place=COWORKING')
      .set(asMaster(master.token));
    expect(coworkingList.status).toBe(200);
    expect(coworkingList.body.length).toBeGreaterThan(0);
    expect(coworkingList.body.every((b: { place: string }) => b.place === 'COWORKING')).toBe(
      true,
    );
  });

  it('переключает запись между студией и коворкингом по правилам процесса', async () => {
    const seat = await createTestSeat('Кресло для переключения');
    workspaceIds.push(seat.workspaceId);

    const slot = slotOn(15, 10, 120);
    const created = await createBooking({
      place: 'STUDIO',
      startAt: slot.startAt,
      endAt: slot.endAt,
    });
    expect(created.status).toBe(201);
    const bookingId = created.body.booking.id;

    // Студия -> коворкинг без кресла запрещена
    const withoutSeat = await request(app)
      .patch(`/api/bookings/${bookingId}`)
      .set(asMaster(master.token))
      .send({ place: 'COWORKING' });
    expect(withoutSeat.status).toBe(400);
    expect(withoutSeat.body.error).toContain('кресло');

    // Студия -> коворкинг с креслом
    const toCoworking = await request(app)
      .patch(`/api/bookings/${bookingId}`)
      .set(asMaster(master.token))
      .send({ place: 'COWORKING', seatId: seat.id });
    expect(toCoworking.status).toBe(200);
    expect(toCoworking.body.booking.place).toBe('COWORKING');
    expect(toCoworking.body.booking.seatId).toBe(seat.id);

    // Коворкинг -> студия: кресло снимается
    const toStudio = await request(app)
      .patch(`/api/bookings/${bookingId}`)
      .set(asMaster(master.token))
      .send({ place: 'STUDIO' });
    expect(toStudio.status).toBe(200);
    expect(toStudio.body.booking.place).toBe('STUDIO');
    expect(toStudio.body.booking.seatId).toBeNull();
  });

  it('показывает расписание студии и учитывает занятость мастера в коворкинге', async () => {
    const seat = await createTestSeat('Кресло для расписания');
    workspaceIds.push(seat.workspaceId);

    const studioSlot = slotOn(16, 10, 120);
    const coworkingSlot = slotOn(16, 14, 120);

    const studioRes = await createBooking({
      place: 'STUDIO',
      startAt: studioSlot.startAt,
      endAt: studioSlot.endAt,
    });
    expect(studioRes.status).toBe(201);

    const coworkingRes = await createBooking({
      place: 'COWORKING',
      seatId: seat.id,
      startAt: coworkingSlot.startAt,
      endAt: coworkingSlot.endAt,
    });
    expect(coworkingRes.status).toBe(201);

    const schedule = await request(app)
      .get(`/api/studio/schedule?date=${dateOn(16)}`)
      .set(asMaster(master.token));

    expect(schedule.status).toBe(200);
    expect(schedule.body.openAt).toBe('09:00');
    expect(schedule.body.closeAt).toBe('22:00');
    // В списке сеансов студии только студийная запись
    expect(schedule.body.bookings).toHaveLength(1);
    expect(schedule.body.bookings[0].id).toBe(studioRes.body.booking.id);

    // Свободные слоты: 10:00 занят студией, 14:00 — записью в коворкинге
    const freeHours = schedule.body.freeSlots.map((slot: string) => new Date(slot).getHours());
    expect(freeHours).toContain(9);
    expect(freeHours).not.toContain(10);
    expect(freeHours).not.toContain(14);
    expect(freeHours).toContain(16);
  });

  it('не позволяет открыть студийный сеанс на время брони кресла в коворкинге', async () => {
    const seat = await createTestSeat('Кресло на время студии');
    workspaceIds.push(seat.workspaceId);
    const slot = slotOn(17, 10, 120);

    await prisma.seatReservation.create({
      data: {
        seatId: seat.id,
        masterId: master.masterId,
        startAt: slot.startAt,
        endAt: slot.endAt,
      },
    });

    const res = await createBooking({
      place: 'STUDIO',
      startAt: slot.startAt,
      endAt: slot.endAt,
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('кресло в коворкинге');
  });
});