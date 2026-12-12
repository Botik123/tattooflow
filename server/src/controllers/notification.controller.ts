import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { resolveMaster } from '../lib/master';
import { AuthRequest } from '../middleware/auth';

/**
 * Напоминания мастеру о записях в ближайшие 24 часа (ТЗ, F-16 / F-18).
 */
export const getUpcomingNotifications = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const upcoming = await prisma.booking.findMany({
      where: {
        masterId: master.id,
        startAt: { gte: now, lte: tomorrow },
        status: { in: ['PLANNED', 'CONFIRMED'] },
      },
      include: { client: true, service: true },
      orderBy: { startAt: 'asc' },
    });

    res.json(
      upcoming.map((b) => ({
        id: b.id,
        message: `Скоро запись: ${b.startAt.toLocaleString('ru-RU', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })} — ${b.service.name}`,
        date: b.startAt,
      })),
    );
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении уведомлений' });
  }
};