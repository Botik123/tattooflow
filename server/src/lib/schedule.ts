import type { $Enums } from '@prisma/client';
import { prisma } from './prisma';

/** Статусы, при которых запись занимает время мастера и кресла. */
export const ACTIVE_BOOKING_STATUSES: $Enums.BookingStatus[] = ['PLANNED', 'CONFIRMED', 'DONE'];

/** Условие пересечения полуинтервалов [start, end) для Prisma-фильтра. */
const overlapFilter = (start: Date, end: Date) => ({
  startAt: { lt: end },
  endAt: { gt: start },
});

export type SeatConflictKind = 'booking' | 'reservation';

export interface SeatConflict {
  kind: SeatConflictKind;
  /** E-mail мастера, занявшего кресло — для понятного сообщения. */
  occupiedBy?: string;
}

/** Есть ли у мастера другая запись, пересекающаяся по времени (ТЗ, F-04). */
export const findMasterConflict = async ({
  masterId,
  start,
  end,
  excludeBookingId,
}: {
  masterId: string;
  start: Date;
  end: Date;
  excludeBookingId?: string;
}): Promise<boolean> => {
  const conflict = await prisma.booking.findFirst({
    where: {
      ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
      masterId,
      status: { in: ACTIVE_BOOKING_STATUSES },
      ...overlapFilter(start, end),
    },
    select: { id: true },
  });

  return Boolean(conflict);
};

/**
 * Занято ли кресло на интервал. Проверяются ОБА источника занятости:
 * записи мастеров и брони кресла (ТЗ, F-04 / F-13).
 *
 * ignoreReservationsOfMasterId — свои брони кресла не считаются конфликтом:
 * мастер арендует место именно для того, чтобы проводить там сеансы.
 */
export const findSeatConflict = async ({
  seatId,
  start,
  end,
  excludeBookingId,
  ignoreReservationsOfMasterId,
}: {
  seatId: string;
  start: Date;
  end: Date;
  excludeBookingId?: string;
  ignoreReservationsOfMasterId?: string;
}): Promise<SeatConflict | null> => {
  const [booking, reservation] = await Promise.all([
    prisma.booking.findFirst({
      where: {
        ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
        seatId,
        status: { in: ACTIVE_BOOKING_STATUSES },
        ...overlapFilter(start, end),
      },
      include: { master: { include: { user: { select: { email: true } } } } },
    }),
    prisma.seatReservation.findFirst({
      where: {
        seatId,
        ...(ignoreReservationsOfMasterId
          ? { masterId: { not: ignoreReservationsOfMasterId } }
          : {}),
        ...overlapFilter(start, end),
      },
      include: { master: { include: { user: { select: { email: true } } } } },
    }),
  ]);

  if (booking) return { kind: 'booking', occupiedBy: booking.master.user.email };
  if (reservation) return { kind: 'reservation', occupiedBy: reservation.master.user.email };

  return null;
};

/** Человекочитаемое сообщение о конфликте кресла. */
export const seatConflictMessage = (conflict: SeatConflict): string => {
  const who = conflict.occupiedBy ? ` (${conflict.occupiedBy})` : '';

  return conflict.kind === 'booking'
    ? `Кресло уже занято записью мастера${who}`
    : `Кресло забронировано мастером${who}`;
};

export interface BusyInterval {
  seatId: string | null;
  start: Date;
  end: Date;
}

/** Все занятые интервалы указанных кресел: записи + брони. */
export const collectSeatBusyIntervals = async (
  seatIds: string[],
  from: Date,
  to: Date,
): Promise<BusyInterval[]> => {
  if (seatIds.length === 0) return [];

  const [bookings, reservations] = await Promise.all([
    prisma.booking.findMany({
      where: {
        seatId: { in: seatIds },
        status: { in: ACTIVE_BOOKING_STATUSES },
        ...overlapFilter(from, to),
      },
      select: { seatId: true, startAt: true, endAt: true },
    }),
    prisma.seatReservation.findMany({
      where: { seatId: { in: seatIds }, ...overlapFilter(from, to) },
      select: { seatId: true, startAt: true, endAt: true },
    }),
  ]);

  return [...bookings, ...reservations].map((item) => ({
    seatId: item.seatId,
    start: item.startAt,
    end: item.endAt,
  }));
};