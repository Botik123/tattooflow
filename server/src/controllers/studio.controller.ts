import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { resolveMaster } from '../lib/master';
import {
  ensureStudio,
  isValidStudioHours,
  studioDayWindow,
} from '../lib/studio';
import { ACTIVE_BOOKING_STATUSES } from '../lib/schedule';
import { AuthRequest } from '../middleware/auth';
import { getFreeSlots } from '../utils/slots';

/**
 * Профиль студии мастера и сводка по студийным сеансам.
 * Студия — отдельный рабочий процесс: сеансы без кресла коворкинга.
 */
export const getStudio = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const studio = await ensureStudio(master.id);

    const bookings = await prisma.booking.findMany({
      where: { masterId: master.id, place: 'STUDIO' },
      select: { status: true, price: true, startAt: true, clientId: true },
    });

    const now = new Date();
    const upcoming = bookings.filter(
      (booking) =>
        (booking.status === 'PLANNED' || booking.status === 'CONFIRMED') &&
        booking.startAt >= now,
    );
    const completed = bookings.filter((booking) => booking.status === 'DONE');

    res.json({
      studio,
      stats: {
        bookingsCount: bookings.length,
        upcomingCount: upcoming.length,
        completedCount: completed.length,
        revenue: completed.reduce((sum, booking) => sum + Number(booking.price), 0),
        clientsCount: new Set(bookings.map((booking) => booking.clientId)).size,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении студии' });
  }
};

/** Обновление профиля и часов работы студии. */
export const updateStudio = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const studio = await ensureStudio(master.id);
    const { name, address, description, openAt, closeAt } = req.body as {
      name?: string;
      address?: string | null;
      description?: string | null;
      openAt?: string;
      closeAt?: string;
    };

    const nextOpenAt = openAt ?? studio.openAt;
    const nextCloseAt = closeAt ?? studio.closeAt;

    if (!isValidStudioHours(nextOpenAt, nextCloseAt)) {
      return res.status(400).json({
        error: 'Время закрытия должно быть позже времени открытия (формат ЧЧ:ММ)',
      });
    }

    const updated = await prisma.studio.update({
      where: { id: studio.id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(address !== undefined ? { address } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(openAt !== undefined ? { openAt } : {}),
        ...(closeAt !== undefined ? { closeAt } : {}),
      },
    });

    res.json({ message: 'Студия обновлена', studio: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при обновлении студии' });
  }
};

/**
 * Расписание студии на день: сеансы в студии, занятые интервалы и свободные слоты.
 * Занятость мастера общая для студии и коворкинга: мастер не может быть в двух
 * местах одновременно, поэтому в busy попадают и записи в коворкинге, и брони кресел.
 */
export const getStudioSchedule = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const studio = await ensureStudio(master.id);
    const rawDate = typeof req.query.date === 'string' ? req.query.date : undefined;
    const day = rawDate ? new Date(`${rawDate}T00:00:00`) : new Date();

    if (Number.isNaN(day.getTime())) {
      return res.status(400).json({ error: 'Некорректная дата' });
    }

    const { start, end } = studioDayWindow(studio, day);

    const [bookings, busyBookings, reservations] = await Promise.all([
      prisma.booking.findMany({
        where: {
          masterId: master.id,
          place: 'STUDIO',
          startAt: { lt: end },
          endAt: { gt: start },
        },
        include: { client: true, service: true, deposit: true },
        orderBy: { startAt: 'asc' },
      }),
      prisma.booking.findMany({
        where: {
          masterId: master.id,
          status: { in: ACTIVE_BOOKING_STATUSES },
          startAt: { lt: end },
          endAt: { gt: start },
        },
        select: { startAt: true, endAt: true },
      }),
      prisma.seatReservation.findMany({
        where: {
          masterId: master.id,
          startAt: { lt: end },
          endAt: { gt: start },
        },
        select: { startAt: true, endAt: true },
      }),
    ]);

    const busy = [...busyBookings, ...reservations].map((item) => ({
      start: item.startAt,
      end: item.endAt,
    }));

    res.json({
      date: rawDate ?? day.toISOString().slice(0, 10),
      openAt: studio.openAt,
      closeAt: studio.closeAt,
      bookings: bookings.map((booking) => ({
        id: booking.id,
        clientName: booking.client.notes || 'Без имени',
        clientPhone: booking.client.phone,
        serviceName: booking.service.name,
        startAt: booking.startAt,
        endAt: booking.endAt,
        duration: booking.duration,
        price: Number(booking.price),
        status: booking.status,
        depositAmount: booking.deposit ? Number(booking.deposit.amount) : 0,
        depositStatus: booking.deposit?.status ?? 'PENDING',
      })),
      busy,
      freeSlots: getFreeSlots(start, end, busy, 60),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении расписания студии' });
  }
};