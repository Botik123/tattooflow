import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';

/** Загрузка кресел коворкинга: брони и записи на кресла (ТЗ, F-14). */
export const getWorkspaceLoad = async (_req: AuthRequest, res: Response) => {
  try {
    const [reservations, bookings] = await Promise.all([
      prisma.seatReservation.findMany({
        include: { seat: true, master: { include: { user: true } } },
        orderBy: { startAt: 'asc' },
      }),
      prisma.booking.findMany({
        where: { seatId: { not: null } },
        include: { seat: true, master: { include: { user: true } }, client: true },
        orderBy: { startAt: 'asc' },
      }),
    ]);

    res.json({ reservations, bookings });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении загрузки' });
  }
};