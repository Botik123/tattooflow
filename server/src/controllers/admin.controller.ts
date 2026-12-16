import { Response } from 'express';
import type { $Enums } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { asInterval, dayWindow, getSlotGrid, intervalsOverlap } from '../utils/slots';

/** Записи, которые реально занимают кресло. */
const ACTIVE_STATUSES: $Enums.BookingStatus[] = ['PLANNED', 'CONFIRMED', 'DONE'];

/**
 * Коворкинг администратора.
 * У каждого администратора — свой набор кресел (ТЗ, п. 5.5:
 * «администратор видит только свой коворкинг»).
 */
const resolveAdminWorkspace = async (adminId: string) => {
  let workspace = await prisma.workspace.findFirst({
    where: { seats: { some: { adminId } } },
    include: { seats: { orderBy: { name: 'asc' } } },
  });

  // Первый вход администратора: создаём его коворкинг с несколькими креслами
  if (!workspace) {
    workspace = await prisma.workspace.create({
      data: {
        name: 'Коворкинг',
        seats: { create: [{ name: 'Кресло №1', adminId }, { name: 'Кресло №2', adminId }] },
      },
      include: { seats: { orderBy: { name: 'asc' } } },
    });
  }

  return workspace;
};

/** Кресло принадлежит администратору (или null, если чужое). */
const findOwnSeat = (seatId: string, adminId: string) =>
  prisma.seat.findFirst({ where: { id: seatId, adminId } });

/**
 * Кресла коворкинга администратора со статистикой на день (ТЗ, F-12 / F-14).
 */
export const getMySeats = async (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.userId;
    const workspace = await resolveAdminWorkspace(adminId);

    const rawDate = typeof req.query.date === 'string' ? req.query.date : undefined;
    const day = rawDate ? new Date(`${rawDate}T00:00:00`) : new Date();
    const { start, end } = dayWindow(day);

    const seatIds = workspace.seats.map((seat) => seat.id);
    const [bookings, reservations] = await Promise.all([
      prisma.booking.findMany({
        where: {
          seatId: { in: seatIds },
          status: { in: ACTIVE_STATUSES },
          startAt: { lt: end },
          endAt: { gt: start },
        },
      }),
      prisma.seatReservation.findMany({
        where: { seatId: { in: seatIds }, startAt: { lt: end }, endAt: { gt: start } },
      }),
    ]);

    res.json({
      workspace: { id: workspace.id, name: workspace.name },
      date: rawDate ?? day.toISOString().slice(0, 10),
      seats: workspace.seats.map((seat) => {
        const seatBookings = bookings.filter((b) => b.seatId === seat.id);
        const seatReservations = reservations.filter((r) => r.seatId === seat.id);
        const hours = [...seatBookings, ...seatReservations].reduce(
          (sum, item) => sum + (item.endAt.getTime() - item.startAt.getTime()) / 3600000,
          0,
        );

        return {
          id: seat.id,
          name: seat.name,
          busyHours: hours,
          reservationsCount: seatReservations.length,
          bookingsCount: seatBookings.length,
        };
      }),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении кресел' });
  }
};

/** Добавить кресло в свой коворкинг. */
export const createSeat = async (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.userId;
    const workspace = await resolveAdminWorkspace(adminId);
    const name = String(req.body.name ?? '').trim();

    if (!name) return res.status(400).json({ error: 'Укажите название кресла' });

    const seat = await prisma.seat.create({
      data: { name, workspaceId: workspace.id, adminId },
    });

    res.status(201).json({ message: 'Кресло добавлено', seat });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при создании кресла' });
  }
};

/**
 * Удалить кресло. Если на него есть активные записи или брони —
 * удалить нельзя: сначала нужно освободить расписание.
 */
export const deleteSeat = async (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.userId;
    const seat = await findOwnSeat(String(req.params.seatId), adminId);

    if (!seat) return res.status(404).json({ error: 'Кресло не найдено' });

    const now = new Date();
    const [activeBookings, upcomingReservations] = await Promise.all([
      prisma.booking.count({
        where: { seatId: seat.id, status: { in: ACTIVE_STATUSES }, endAt: { gte: now } },
      }),
      prisma.seatReservation.count({ where: { seatId: seat.id, endAt: { gte: now } } }),
    ]);

    if (activeBookings > 0 || upcomingReservations > 0) {
      return res.status(409).json({
        error: 'На кресло есть записи или брони — сначала освободите расписание',
      });
    }

    await prisma.seat.delete({ where: { id: seat.id } });

    res.json({ message: 'Кресло удалено' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при удалении кресла' });
  }
};

/**
 * Сетка «кресла × время» с указанием, кто и чем занят (ТЗ, F-14).
 */
export const getWorkspaceDay = async (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.userId;
    const workspace = await resolveAdminWorkspace(adminId);

    const rawDate = typeof req.query.date === 'string' ? req.query.date : undefined;
    const day = rawDate ? new Date(`${rawDate}T00:00:00`) : new Date();
    if (Number.isNaN(day.getTime())) {
      return res.status(400).json({ error: 'Некорректная дата' });
    }

    const { start, end } = dayWindow(day);
    const seatIds = workspace.seats.map((seat) => seat.id);

    const [bookings, reservations] = await Promise.all([
      prisma.booking.findMany({
        where: {
          seatId: { in: seatIds },
          status: { in: ACTIVE_STATUSES },
          startAt: { lt: end },
          endAt: { gt: start },
        },
        include: {
          master: { include: { user: { select: { email: true } } } },
          client: true,
        },
        orderBy: { startAt: 'asc' },
      }),
      prisma.seatReservation.findMany({
        where: { seatId: { in: seatIds }, startAt: { lt: end }, endAt: { gt: start } },
        include: { master: { include: { user: { select: { email: true } } } } },
        orderBy: { startAt: 'asc' },
      }),
    ]);

    const grid = getSlotGrid(start, end, [], 60);

    res.json({
      date: rawDate ?? day.toISOString().slice(0, 10),
      workspace: { id: workspace.id, name: workspace.name },
      grid,
      seats: workspace.seats.map((seat) => {
        const seatBookings = bookings.filter((b) => b.seatId === seat.id);
        const seatReservations = reservations.filter((r) => r.seatId === seat.id);

        return {
          seatId: seat.id,
          seatName: seat.name,
          slots: grid.map((slot) => {
            const booking = seatBookings.find((b) => intervalsOverlap(slot, asInterval(b)));
            const reservation = seatReservations.find((r) => intervalsOverlap(slot, asInterval(r)));

            if (!booking && !reservation) {
              return { start: slot.start, busy: false };
            }

            return {
              start: slot.start,
              busy: true,
              kind: booking ? 'booking' : 'reservation',
              masterEmail: booking ? booking.master.user.email : reservation!.master.user.email,
              clientName: booking ? booking.client.notes : null,
              label: booking ? 'Сеанс' : 'Бронь кресла',
            };
          }),
          reservations: seatReservations.map((r) => ({
            id: r.id,
            masterEmail: r.master.user.email,
            startAt: r.startAt,
            endAt: r.endAt,
          })),
        };
      }),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при загрузке расписания коворкинга' });
  }
};

/**
 * Отмена брони кресла администратором с уведомлением мастера (ТЗ, F-15).
 */
export const cancelReservation = async (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.userId;

    const reservation = await prisma.seatReservation.findFirst({
      where: { id: String(req.params.reservationId), seat: { adminId } },
      include: { seat: true, master: true },
    });

    if (!reservation) return res.status(404).json({ error: 'Бронь не найдена' });

    await prisma.seatReservation.delete({ where: { id: reservation.id } });

    // Уведомление мастеру: его бронь снята администратором (ТЗ, F-15)
    await prisma.notification.create({
      data: {
        userId: reservation.master.userId,
        type: 'RESERVATION_CANCELLED',
        payload: {
          reservationId: reservation.id,
          seatName: reservation.seat.name,
          startAt: reservation.startAt,
          endAt: reservation.endAt,
        },
      },
    });

    res.json({ message: 'Бронь отменена, мастер уведомлён' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при отмене брони' });
  }
};

/**
 * График мастеров в коворкинге: кто сколько часов работает и когда (ТЗ, F-14).
 */
export const getMastersSchedule = async (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.userId;
    const workspace = await resolveAdminWorkspace(adminId);
    const seatIds = workspace.seats.map((seat) => seat.id);

    const rawDate = typeof req.query.date === 'string' ? req.query.date : undefined;
    const day = rawDate ? new Date(`${rawDate}T00:00:00`) : new Date();
    const { start, end } = dayWindow(day);

    const [bookings, reservations] = await Promise.all([
      prisma.booking.findMany({
        where: {
          seatId: { in: seatIds },
          status: { in: ACTIVE_STATUSES },
          startAt: { lt: end },
          endAt: { gt: start },
        },
        include: { master: { include: { user: { select: { email: true } } } }, seat: true },
        orderBy: { startAt: 'asc' },
      }),
      prisma.seatReservation.findMany({
        where: { seatId: { in: seatIds }, startAt: { lt: end }, endAt: { gt: start } },
        include: { master: { include: { user: { select: { email: true } } } }, seat: true },
        orderBy: { startAt: 'asc' },
      }),
    ]);

    const byMaster = new Map<
      string,
      { masterEmail: string; hours: number; items: Array<Record<string, unknown>> }
    >();

    const track = (email: string, from: Date, to: Date, item: Record<string, unknown>) => {
      const entry = byMaster.get(email) ?? { masterEmail: email, hours: 0, items: [] };
      entry.hours += (to.getTime() - from.getTime()) / 3600000;
      entry.items.push(item);
      byMaster.set(email, entry);
    };

    for (const booking of bookings) {
      track(booking.master.user.email, booking.startAt, booking.endAt, {
        kind: 'booking',
        seatName: booking.seat?.name ?? null,
        startAt: booking.startAt,
        endAt: booking.endAt,
      });
    }

    for (const reservation of reservations) {
      track(reservation.master.user.email, reservation.startAt, reservation.endAt, {
        kind: 'reservation',
        seatName: reservation.seat?.name ?? null,
        startAt: reservation.startAt,
        endAt: reservation.endAt,
      });
    }

    res.json({
      date: rawDate ?? day.toISOString().slice(0, 10),
      masters: [...byMaster.values()].sort((a, b) => b.hours - a.hours),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении графика мастеров' });
  }
};