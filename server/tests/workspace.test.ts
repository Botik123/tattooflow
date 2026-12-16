import request from 'supertest';
import express from 'express';
import workspaceRoutes from '../src/routes/workspace.routes';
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
app.use('/api/workspaces', workspaceRoutes);
app.use('/api/bookings', bookingRoutes);

const asMaster = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('Workspace API (занятость кресел)', () => {
  let owner: Awaited<ReturnType<typeof createTestMaster>>;
  let other: Awaited<ReturnType<typeof createTestMaster>>;
  const phones: string[] = [];
  const workspaceIds: string[] = [];

  const newPhone = () => {
    const phone = `78${Date.now()}${Math.floor(Math.random() * 1000)}`;
    phones.push(phone);
    return phone;
  };

  beforeAll(async () => {
    owner = await createTestMaster();
    other = await createTestMaster();
  });

  afterAll(async () => {
    await cleanupClients(phones);
    await cleanupMasters([owner.masterId, other.masterId]);
    await cleanupSeats(workspaceIds);
    await prisma.$disconnect();
  });

  it('не должен бронировать кресло, занятое записью мастера', async () => {
    const seat = await createTestSeat('Кресло с записью');
    workspaceIds.push(seat.workspaceId);
    const { startAt, endAt } = slotOn(6, 10, 120);

    const booking = await request(app)
      .post('/api/bookings')
      .set(asMaster(owner.token))
      .send({
        clientName: 'Клиент Кресла',
        clientPhone: newPhone(),
        startAt,
        endAt,
        seatId: seat.id,
      });
    expect(booking.status).toBe(201);

    // Второй мастер пытается забронировать то же кресло на это время
    const res = await request(app)
      .post(`/api/workspaces/seats/${seat.id}/reserve`)
      .set(asMaster(other.token))
      .send({ startAt, endAt });

    expect(res.status).toBe(409);
    expect(res.body.error).toContain('Кресло уже занято');
  });

  it('не должен бронировать кресло мастеру, у которого уже есть запись', async () => {
    const seat = await createTestSeat('Свободное кресло');
    workspaceIds.push(seat.workspaceId);
    const { startAt, endAt } = slotOn(7, 10, 120);

    const booking = await request(app)
      .post('/api/bookings')
      .set(asMaster(other.token))
      .send({
        clientName: 'Занятый Мастер',
        clientPhone: newPhone(),
        startAt,
        endAt,
      });
    expect(booking.status).toBe(201);

    const res = await request(app)
      .post(`/api/workspaces/seats/${seat.id}/reserve`)
      .set(asMaster(other.token))
      .send({ startAt, endAt });

    expect(res.status).toBe(409);
    expect(res.body.error).toContain('уже есть запись');
  });

  it('два мастера не могут занять одно кресло на одно время', async () => {
    const seat = await createTestSeat('Спорное кресло');
    workspaceIds.push(seat.workspaceId);
    const { startAt, endAt } = slotOn(8, 15, 120);

    const first = await request(app)
      .post(`/api/workspaces/seats/${seat.id}/reserve`)
      .set(asMaster(owner.token))
      .send({ startAt, endAt });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post(`/api/workspaces/seats/${seat.id}/reserve`)
      .set(asMaster(other.token))
      .send({ startAt, endAt });
    expect(second.status).toBe(409);
    expect(second.body.error).toContain('Кресло забронировано');
  });

  it('сетка дня показывает и брони, и записи как занятость', async () => {
    const seat = await createTestSeat('Кресло в сетке');
    workspaceIds.push(seat.workspaceId);
    const { startAt } = slotOn(9, 12, 120);
    const endAt = new Date(startAt.getTime() + 2 * 60 * 60 * 1000);

    await request(app)
      .post(`/api/workspaces/seats/${seat.id}/reserve`)
      .set(asMaster(owner.token))
      .send({ startAt, endAt });

    const date = startAt.toISOString().slice(0, 10);
    const res = await request(app)
      .get('/api/workspaces/day')
      .query({ date })
      .set(asMaster(other.token));

    expect(res.status).toBe(200);

    const row = res.body.seats.find((item: { seatId: string }) => item.seatId === seat.id);
    expect(row).toBeDefined();
    expect(row.slots.filter((slot: { busy: boolean }) => slot.busy).length).toBeGreaterThan(0);
  });
});