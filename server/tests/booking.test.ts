import request from 'supertest';
import express from 'express';
import bookingRoutes from '../src/routes/booking.routes';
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

const asMaster = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('Booking API', () => {
  let master: Awaited<ReturnType<typeof createTestMaster>>;
  const phones: string[] = [];
  const workspaceIds: string[] = [];

  const newPhone = () => {
    const phone = `79${Date.now()}${Math.floor(Math.random() * 1000)}`;
    phones.push(phone);
    return phone;
  };

  beforeAll(async () => {
    master = await createTestMaster();
  });

  afterAll(async () => {
    await cleanupClients(phones);
    await cleanupMasters([master.masterId]);
    await cleanupSeats(workspaceIds);
    await prisma.$disconnect();
  });

  it('не должен создавать две записи на одно время', async () => {
    const { startAt, endAt } = slotOn(1, 10, 120);

    const res1 = await request(app)
      .post('/api/bookings')
      .set(asMaster(master.token))
      .send({
        clientName: 'Тест Клиент 1',
        clientPhone: newPhone(),
        startAt,
        endAt,
        price: 5000,
        depositAmount: 1000,
      });

    expect(res1.status).toBe(201);

    const res2 = await request(app)
      .post('/api/bookings')
      .set(asMaster(master.token))
      .send({
        clientName: 'Тест Клиент 2',
        clientPhone: newPhone(),
        startAt,
        endAt,
        price: 5000,
        depositAmount: 1000,
      });

    expect(res2.status).toBe(400);
    expect(res2.body.error).toContain('уже есть запись');
  });

  it('хранит цену и длительность в записи: правка одной не меняет другую', async () => {
    const serviceName = `Снапшот ${Date.now()}`;
    const first = slotOn(2, 10, 120);
    const second = slotOn(2, 14, 120);

    const res1 = await request(app)
      .post('/api/bookings')
      .set(asMaster(master.token))
      .send({
        clientName: 'Клиент Снапшот 1',
        clientPhone: newPhone(),
        serviceName,
        duration: 120,
        startAt: first.startAt,
        endAt: first.endAt,
        price: 5000,
      });
    expect(res1.status).toBe(201);

    const res2 = await request(app)
      .post('/api/bookings')
      .set(asMaster(master.token))
      .send({
        clientName: 'Клиент Снапшот 2',
        clientPhone: newPhone(),
        serviceName,
        duration: 120,
        startAt: second.startAt,
        endAt: second.endAt,
        price: 5000,
      });
    expect(res2.status).toBe(201);

    // Меняем условия только у первой записи
    const patched = await request(app)
      .patch(`/api/bookings/${res1.body.booking.id}`)
      .set(asMaster(master.token))
      .send({ price: 9000, duration: 90 });
    expect(patched.status).toBe(200);
    expect(patched.body.booking.price).toBe(9000);
    expect(patched.body.booking.duration).toBe(90);

    // Вторая запись и справочник услуг не должны измениться
    const secondAfter = await prisma.booking.findUniqueOrThrow({
      where: { id: res2.body.booking.id },
    });
    expect(Number(secondAfter.price)).toBe(5000);
    expect(secondAfter.duration).toBe(120);

    const service = await prisma.service.findFirstOrThrow({
      where: { masterId: master.masterId, name: serviceName },
    });
    expect(Number(service.price)).toBe(5000);
    expect(service.duration).toBe(120);
  });

  it('не должен занимать кресло, забронированное другим мастером', async () => {
    const other = await createTestMaster();
    const seat = await createTestSeat('Кресло под бронью');
    workspaceIds.push(seat.workspaceId);
    const { startAt, endAt } = slotOn(3, 12, 120);

    await prisma.seatReservation.create({
      data: { seatId: seat.id, masterId: other.masterId, startAt, endAt },
    });

    const res = await request(app)
      .post('/api/bookings')
      .set(asMaster(master.token))
      .send({
        clientName: 'Клиент Конфликт',
        clientPhone: newPhone(),
        startAt,
        endAt,
        seatId: seat.id,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Кресло');

    await cleanupMasters([other.masterId]);
  });

  it('позволяет мастеру работать на кресле, которое он сам забронировал', async () => {
    const seat = await createTestSeat('Своё кресло');
    workspaceIds.push(seat.workspaceId);
    const { startAt, endAt } = slotOn(4, 12, 120);

    await prisma.seatReservation.create({
      data: { seatId: seat.id, masterId: master.masterId, startAt, endAt },
    });

    const res = await request(app)
      .post('/api/bookings')
      .set(asMaster(master.token))
      .send({
        clientName: 'Клиент На Своём Кресле',
        clientPhone: newPhone(),
        startAt,
        endAt,
        seatId: seat.id,
      });

    expect(res.status).toBe(201);
  });

  it('не хранит пароль технического клиента открытым текстом', async () => {
    const phone = newPhone();

    const res = await request(app)
      .post('/api/bookings')
      .set(asMaster(master.token))
      .send({
        clientName: 'Новый Клиент',
        clientPhone: phone,
        ...slotOn(5, 10, 60),
      });
    expect(res.status).toBe(201);

    const client = await prisma.client.findFirstOrThrow({
      where: { phone },
      include: { user: true },
    });

    expect(client.user.password).not.toBe('temp_password');
    expect(client.user.password.startsWith('$2')).toBe(true);
  });
});