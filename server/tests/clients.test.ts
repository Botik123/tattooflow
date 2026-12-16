import request from 'supertest';
import express from 'express';
import clientRoutes from '../src/routes/client.routes';
import bookingRoutes from '../src/routes/booking.routes';
import { prisma } from '../src/lib/prisma';
import {
  cleanupClients,
  cleanupMasters,
  createTestMaster,
  slotOn,
} from './helpers';

const app = express();
app.use(express.json());
app.use('/api/clients', clientRoutes);
app.use('/api/bookings', bookingRoutes);

const asMaster = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('Clients API (агрегаты карточки)', () => {
  let master: Awaited<ReturnType<typeof createTestMaster>>;
  const phones: string[] = [];

  const newPhone = () => {
    const phone = `77${Date.now()}${Math.floor(Math.random() * 1000)}`;
    phones.push(phone);
    return phone;
  };

  beforeAll(async () => {
    master = await createTestMaster();
  });

  afterAll(async () => {
    await cleanupClients(phones);
    await cleanupMasters([master.masterId]);
    await prisma.$disconnect();
  });

  it('карточка клиента содержит сумму и количество сеансов без отменённых', async () => {
    const phone = newPhone();

    const active = await request(app)
      .post('/api/bookings')
      .set(asMaster(master.token))
      .send({
        clientName: 'Клиент Карточки',
        clientPhone: phone,
        price: 5000,
        duration: 120,
        ...slotOn(10, 10, 120),
      });
    expect(active.status).toBe(201);

    const cancelled = await request(app)
      .post('/api/bookings')
      .set(asMaster(master.token))
      .send({
        clientName: 'Клиент Карточки',
        clientPhone: phone,
        price: 3000,
        duration: 60,
        ...slotOn(10, 15, 60),
      });
    expect(cancelled.status).toBe(201);

    const cancelRes = await request(app)
      .delete(`/api/bookings/${cancelled.body.booking.id}`)
      .set(asMaster(master.token));
    expect(cancelRes.status).toBe(200);

    const clientId = active.body.booking.clientId;

    // Карточка: сумма и счётчики не должны падать и не включать отменённый сеанс
    const card = await request(app)
      .get(`/api/clients/${clientId}`)
      .set(asMaster(master.token));

    expect(card.status).toBe(200);
    expect(card.body.totalSpent).toBe(5000);
    expect(card.body.sessionsCount).toBe(1);
    expect(card.body.sessions).toHaveLength(2);
    expect(card.body.sessions[0]).toHaveProperty('duration');

    // Список клиентов считает так же
    const list = await request(app).get('/api/clients').set(asMaster(master.token));
    expect(list.status).toBe(200);

    const row = list.body.find((item: { id: string }) => item.id === clientId);
    expect(row.totalSpent).toBe(5000);
    expect(row.sessionsCount).toBe(1);
  });
});