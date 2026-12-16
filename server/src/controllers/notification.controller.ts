import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';

/** Подписи к уведомлениям, которые создаёт система. */
const NOTIFICATION_MESSAGES: Record<string, (payload: Record<string, unknown>) => string> = {
  RESERVATION_CANCELLED: (payload) =>
    `Администратор снял вашу бронь кресла «${payload.seatName ?? '—'}» на ${new Date(
      String(payload.startAt),
    ).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`,
};

/**
 * Лента уведомлений пользователя: напоминания о записях в ближайшие 24 часа
 * (ТЗ, F-16 / F-18) и события, созданные системой (например, F-15).
 */
export const getUpcomingNotifications = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: 'Неавторизован' });

    const [upcoming, system] = await Promise.all([
      getBookingReminders(userId),
      prisma.notification.findMany({
        where: { userId, readAt: null },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    const systemItems = system.map((item) => {
      const payload = (item.payload ?? {}) as Record<string, unknown>;
      const build = NOTIFICATION_MESSAGES[item.type];

      return {
        id: item.id,
        message: build ? build(payload) : 'Изменение в расписании коворкинга',
        date: item.createdAt,
      };
    });

    res.json([...systemItems, ...upcoming]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении уведомлений' });
  }
};

/** Напоминания мастеру о его записях в ближайшие 24 часа. */
const getBookingReminders = async (userId: string) => {
  const master = await prisma.master.findUnique({ where: { userId } });
  if (!master) return [];

  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const upcoming = await prisma.booking.findMany({
    where: {
      masterId: master.id,
      startAt: { gte: now, lte: tomorrow },
      status: { in: ['PLANNED', 'CONFIRMED'] },
    },
    include: { service: true },
    orderBy: { startAt: 'asc' },
  });

  return upcoming.map((b) => ({
    id: b.id,
    message: `Скоро запись: ${b.startAt.toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })} — ${b.service.name}`,
    date: b.startAt,
  }));
};