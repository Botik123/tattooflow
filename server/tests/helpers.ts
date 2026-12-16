import jwt from 'jsonwebtoken';
import { prisma } from '../src/lib/prisma';

/** Секрет берётся из того же места, что и в приложении. */
export const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';

export interface TestMaster {
  userId: string;
  masterId: string;
  token: string;
}

const unique = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

/** Мастер с готовым JWT-токеном. */
export const createTestMaster = async (): Promise<TestMaster> => {
  const user = await prisma.user.create({
    data: {
      email: unique('master') + '@example.com',
      password: 'hashed-for-test',
      role: 'MASTER',
      master: { create: {} },
    },
    include: { master: true },
  });

  return {
    userId: user.id,
    masterId: user.master!.id,
    token: jwt.sign({ userId: user.id, role: 'MASTER' }, JWT_SECRET),
  };
};

export interface TestAdmin {
  userId: string;
  token: string;
}

/** Администратор коворкинга с готовым JWT-токеном. */
export const createTestAdmin = async (): Promise<TestAdmin> => {
  const user = await prisma.user.create({
    data: {
      email: unique('admin') + '@example.com',
      password: 'hashed-for-test',
      role: 'ADMIN',
    },
  });

  return {
    userId: user.id,
    token: jwt.sign({ userId: user.id, role: 'ADMIN' }, JWT_SECRET),
  };
};

/** Удаляет администратора, его коворкинги и уведомления. */
export const cleanupAdmin = async (admin: TestAdmin) => {
  await prisma.notification.deleteMany({ where: { userId: admin.userId } });
  await prisma.workspace.deleteMany({ where: { seats: { some: { adminId: admin.userId } } } });
  await prisma.user.deleteMany({ where: { id: admin.userId } });
};

/** Кресло в отдельном тестовом коворкинге. */
export const createTestSeat = async (name = 'Тестовое кресло') => {
  const workspace = await prisma.workspace.create({
    data: { name: unique('Коворкинг'), seats: { create: { name } } },
    include: { seats: true },
  });

  return workspace.seats[0];
};

/** Удаляет мастеров и всё, что с ними связано. */
export const cleanupMasters = async (masterIds: string[]) => {
  await prisma.booking.deleteMany({ where: { masterId: { in: masterIds } } });
  await prisma.seatReservation.deleteMany({ where: { masterId: { in: masterIds } } });
  await prisma.service.deleteMany({ where: { masterId: { in: masterIds } } });

  const userIds = (
    await prisma.master.findMany({ where: { id: { in: masterIds } }, select: { userId: true } })
  ).map((master) => master.userId);

  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
};

/** Удаляет клиентов по телефонам (вместе с техническими учётками). */
export const cleanupClients = async (phones: string[]) => {
  await prisma.booking.deleteMany({ where: { client: { phone: { in: phones } } } });

  const userIds = (
    await prisma.client.findMany({ where: { phone: { in: phones } }, select: { userId: true } })
  ).map((client) => client.userId);

  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
};

export const cleanupSeats = async (workspaceIds: string[]) => {
  await prisma.workspace.deleteMany({ where: { id: { in: workspaceIds } } });
};

/** Интервал на указанный день, чтобы тесты не зависели от текущего времени. */
export const slotOn = (dayOffset: number, hour: number, durationMinutes: number) => {
  const startAt = new Date();
  startAt.setDate(startAt.getDate() + dayOffset);
  startAt.setHours(hour, 0, 0, 0);

  return {
    startAt,
    endAt: new Date(startAt.getTime() + durationMinutes * 60 * 1000),
  };
};