import request from 'supertest';
import express from 'express';
import authRoutes from '../src/routes/auth.routes';
import { prisma } from '../src/lib/prisma';

// Создаем тестовое приложение
const app = express();
app.use(express.json());
app.use('/api/auth', authRoutes);

describe('Auth API', () => {
  const testEmail = `test_${Date.now()}@example.com`;
  const testPassword = 'password123';

  afterAll(async () => {
    
    await prisma.user.deleteMany({ where: { email: testEmail } });
    await prisma.$disconnect();
  });


  it('должен регистрировать нового пользователя', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        email: testEmail,
        password: testPassword,
        role: 'MASTER'
      });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('accessToken');
    expect(res.body.user.email).toBe(testEmail);
  });


  it('не должен регистрировать пользователя с существующим email', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        email: testEmail,
        password: testPassword,
        role: 'MASTER'
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('уже существует');
  });

  it('должен логинить пользователя с правильными данными', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: testEmail,
        password: testPassword
      });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('accessToken');
  });


  it('не должен логинить пользователя с неверным паролем', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: testEmail,
        password: 'wrongpassword'
      });

    expect(res.status).toBe(401);
    expect(res.body.error).toContain('Неверный');
  });
});