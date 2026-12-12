import request from 'supertest';
import express from 'express';
import bookingRoutes from '../src/routes/booking.routes';
import { prisma } from '../src/lib/prisma';
import jwt from 'jsonwebtoken';

const app = express();
app.use(express.json());
app.use('/api/bookings', bookingRoutes);

describe('Booking API (Conflict check)', () => {
  let token: string;
  let masterId: string;
  let userId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        email: `booking_test_${Date.now()}@example.com`,
        password: 'password',
        role: 'MASTER',
        master: { create: {} }
      },
      include: { master: true }
    });
    userId = user.id;
    masterId = user.master!.id;
    token = jwt.sign({ userId: user.id, role: 'MASTER' }, process.env.JWT_SECRET || 'fallback_secret');
  });

  afterAll(async () => {
    // Убираем только данные, созданные этим тестом
    await prisma.booking.deleteMany({ where: { masterId } }).catch(() => undefined);
    await prisma.service.deleteMany({ where: { masterId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it('не должен создавать две записи на одно время', async () => {
    const startAt = new Date();
    startAt.setDate(startAt.getDate() + 1); 
    const endAt = new Date(startAt.getTime() + 2 * 60 * 60 * 1000); 


    const res1 = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        clientName: 'Тест Клиент 1',
        clientPhone: '1111111111',
        startAt,
        endAt,
        price: 5000,
        depositAmount: 1000
      });

    expect(res1.status).toBe(201);


    const res2 = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        clientName: 'Тест Клиент 2',
        clientPhone: '2222222222',
        startAt,
        endAt,
        price: 5000,
        depositAmount: 1000
      });

    expect(res2.status).toBe(400);
    expect(res2.body.error).toContain('уже есть запись');
  });
});