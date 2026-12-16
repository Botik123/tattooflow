import request from 'supertest';
import express from 'express';
import adminRoutes from '../src/routes/admin.routes';
import bookingRoutes from '../src/routes/booking.routes';
import workspaceRoutes from '../src/routes/workspace.routes';
import notificationRoutes from '../src/routes/notification.routes';
import { prisma } from '../src/lib/prisma';
import {
  cleanupAdmin,
  cleanupClients,
  cleanupMasters,
  createTestAdmin,
  createTestMaster,
  slotOn,
} from './helpers';

const app = express();
app.use(express.json());
app.use('/api/admin', adminRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/workspaces', workspaceRoutes);
app.use('/api/notifications', notificationRoutes);

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('Admin API (коворкинг)', () => {
  let admin: Awaited<ReturnType<typeof createTestAdmin>>;
  let otherAdmin: Awaited<ReturnType<typeof createTestAdmin>>;
  let master: Awaited<ReturnType<typeof createTestMaster>>;
  const phones: string[] = [];

  const newPhone = () => {
    const phone = `76${Date.now()}${Math.floor(Math.random() * 1000)}`;
    phones.push(phone);
    return phone;
  };

  beforeAll(async () => {
    admin = await createTestAdmin();
    otherAdmin = await createTestAdmin();
    master = await createTestMaster();
  });

  afterAll(async () => {
    await cleanupClients(phones);
    await cleanupMasters([master.masterId]);
    await cleanupAdmin(admin);
    await cleanupAdmin(otherAdmin);
    await prisma.$disconnect();
  });

  it('мастеру недоступен раздел администратора', async () => {
    const res = await request(app).get('/api/admin/seats').set(bearer(master.token));
    expect(res.status).toBe(403);
  });

  it('администратор получает свой коворкинг с креслами', async () => {
    const res = await request(app).get('/api/admin/seats').set(bearer(admin.token));

    expect(res.status).toBe(200);
    expect(res.body.workspace).toHaveProperty('name');
    expect(res.body.seats.length).toBeGreaterThan(0);
    expect(res.body.seats[0]).toHaveProperty('busyHours');
  });

  it('администратор добавляет и удаляет свободное кресло', async () => {
    const created = await request(app)
      .post('/api/admin/seats')
      .set(bearer(admin.token))
      .send({ name: 'Кресло для удаления' });

    expect(created.status).toBe(201);
    expect(created.body.seat.name).toBe('Кресло для удаления');

    const removed = await request(app)
      .delete(`/api/admin/seats/${created.body.seat.id}`)
      .set(bearer(admin.token));

    expect(removed.status).toBe(200);
  });

  it('нельзя удалить кресло с будущей записью', async () => {
    const created = await request(app)
      .post('/api/admin/seats')
      .set(bearer(admin.token))
      .send({ name: 'Занятое кресло' });

    const seatId = created.body.seat.id as string;

    const booking = await request(app)
      .post('/api/bookings')
      .set(bearer(master.token))
      .send({
        clientName: 'Клиент Админа',
        clientPhone: newPhone(),
        seatId,
        ...slotOn(12, 11, 120),
      });
    expect(booking.status).toBe(201);

    const removed = await request(app)
      .delete(`/api/admin/seats/${seatId}`)
      .set(bearer(admin.token));

    expect(removed.status).toBe(409);
    expect(removed.body.error).toContain('записи или брони');
  });

  it('сетка дня показывает, кто занимает кресло', async () => {
    const created = await request(app)
      .post('/api/admin/seats')
      .set(bearer(admin.token))
      .send({ name: 'Кресло в сетке админа' });

    const seatId = created.body.seat.id as string;
    const { startAt, endAt } = slotOn(13, 12, 120);

    await request(app)
      .post('/api/workspaces/seats/' + seatId + '/reserve')
      .set(bearer(master.token))
      .send({ startAt, endAt });

    const date = startAt.toISOString().slice(0, 10);
    const res = await request(app)
      .get('/api/admin/day')
      .query({ date })
      .set(bearer(admin.token));

    expect(res.status).toBe(200);

    const row = res.body.seats.find((s: { seatId: string }) => s.seatId === seatId);
    expect(row).toBeDefined();
    expect(row.reservations).toHaveLength(1);

    const busySlot = row.slots.find((slot: { busy: boolean }) => slot.busy);
    expect(busySlot).toBeDefined();
    expect(busySlot.kind).toBe('reservation');
    expect(busySlot.masterEmail).toContain('master_');
  });

  it('администратор снимает бронь и уведомляет мастера', async () => {
    const created = await request(app)
      .post('/api/admin/seats')
      .set(bearer(admin.token))
      .send({ name: 'Кресло под отмену' });

    const seatId = created.body.seat.id as string;
    const { startAt, endAt } = slotOn(14, 16, 120);

    const reserved = await request(app)
      .post(`/api/workspaces/seats/${seatId}/reserve`)
      .set(bearer(master.token))
      .send({ startAt, endAt });
    expect(reserved.status).toBe(201);

    const reservationId = reserved.body.reservation.id as string;

    const cancelled = await request(app)
      .delete(`/api/admin/reservations/${reservationId}`)
      .set(bearer(admin.token));
    expect(cancelled.status).toBe(200);

    const notifications = await request(app)
      .get('/api/notifications')
      .set(bearer(master.token));

    expect(notifications.status).toBe(200);
    expect(
      notifications.body.some((item: { message: string }) => item.message.includes('снял')),
    ).toBe(true);
  });

  it('администратор видит график мастеров', async () => {
    const created = await request(app)
      .post('/api/admin/seats')
      .set(bearer(admin.token))
      .send({ name: 'Кресло для графика' });

    const seatId = created.body.seat.id as string;
    const { startAt, endAt } = slotOn(15, 10, 180);

    await request(app)
      .post('/api/bookings')
      .set(bearer(master.token))
      .send({
        clientName: 'Клиент Графика',
        clientPhone: newPhone(),
        seatId,
        startAt,
        endAt,
      });

    const date = startAt.toISOString().slice(0, 10);
    const res = await request(app)
      .get('/api/admin/masters-schedule')
      .query({ date })
      .set(bearer(admin.token));

    expect(res.status).toBe(200);
    expect(res.body.masters.length).toBeGreaterThan(0);
    expect(res.body.masters[0].hours).toBeGreaterThanOrEqual(3);
  });

  it('администраторы не видят чужие кресла', async () => {
    const created = await request(app)
      .post('/api/admin/seats')
      .set(bearer(admin.token))
      .send({ name: 'Личное кресло админа' });

    const seatId = created.body.seat.id as string;

    const res = await request(app).get('/api/admin/seats').set(bearer(otherAdmin.token));
    expect(res.status).toBe(200);
    expect(res.body.seats.some((seat: { id: string }) => seat.id === seatId)).toBe(false);

    const deleteAttempt = await request(app)
      .delete(`/api/admin/seats/${seatId}`)
      .set(bearer(otherAdmin.token));
    expect(deleteAttempt.status).toBe(404);
  });
});