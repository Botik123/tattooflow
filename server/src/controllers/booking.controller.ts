import { Response } from 'express';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import type { $Enums, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { resolveMaster } from '../lib/master';
import {
  findMasterConflict,
  findSeatConflict,
  seatConflictMessage,
} from '../lib/schedule';
import { AuthRequest } from '../middleware/auth';

type BookingFull = Prisma.BookingGetPayload<{
  include: { client: true; service: true; deposit: true; seat: true };
}>;

/** Единый формат записи для клиента. */
const toBookingDto = (b: BookingFull) => ({
  id: b.id,
  clientId: b.client.id,
  clientName: b.client.notes || 'Без имени',
  clientPhone: b.client.phone,
  serviceId: b.service.id,
  serviceName: b.service.name,
  // Цена и длительность берутся из записи (снапшот), а не из справочника услуг
  duration: b.duration,
  price: Number(b.price),
  startAt: b.startAt,
  endAt: b.endAt,
  status: b.status,
  depositAmount: b.deposit ? Number(b.deposit.amount) : 0,
  depositStatus: b.deposit?.status ?? 'PENDING',
  seatId: b.seatId,
  seatName: b.seat?.name ?? null,
});

/** Запись, принадлежащая мастеру (или null, если чужая/не существует). */
const findOwnBooking = (masterId: string, bookingId: string) =>
  prisma.booking.findFirst({
    where: { id: bookingId, masterId },
    include: { service: true },
  });

/**
 * Возвращает услугу мастера с указанным названием, создавая её при первом
 * использовании. Существующая услуга НЕ перезаписывается: правка записи
 * не должна менять справочник и другие записи.
 */
const ensureService = async (
  masterId: string,
  name: string,
  duration: number,
  price: number,
) => {
  const existing = await prisma.service.findFirst({ where: { masterId, name } });
  if (existing) return existing;

  return prisma.service.create({
    data: { masterId, name, duration, price },
  });
};

export const createBooking = async (req: AuthRequest, res: Response) => {
  try {
    const {
      clientName,
      clientPhone,
      startAt,
      endAt,
      serviceName,
      duration,
      price,
      depositAmount,
      seatId,
    } = req.body;
    const userId = req.user?.userId;

    if (!userId) return res.status(401).json({ error: 'Неавторизован' });

    const master = await prisma.master.findUnique({ where: { userId } });

    if (!master) {
      const newMaster = await prisma.master.create({ data: { userId } });
      return res
        .status(201)
        .json({ message: 'Профиль мастера создан, попробуйте снова', masterId: newMaster.id });
    }

    let client = await prisma.client.findFirst({ where: { phone: clientPhone } });

    if (!client) {
      // Пароль технического пользователя — случайный хэш: войти под ним нельзя,
      // и в БД не остаётся пароля открытым текстом.
      const placeholderPassword = await bcrypt.hash(randomUUID(), 10);

      const clientUser = await prisma.user.create({
        data: {
          email: `client-${randomUUID()}@temp.tattooflow.local`,
          password: placeholderPassword,
          role: 'CLIENT',
          client: {
            create: {
              phone: clientPhone,
              notes: `Создан автоматически: ${clientName}`,
            },
          },
        },
        include: { client: true },
      });
      client = clientUser.client;
    }

    if (!client) {
      return res.status(500).json({ error: 'Не удалось создать карточку клиента' });
    }

    const serviceNameFinal = serviceName || 'Тату-сеанс';
    const durationFinal = duration ?? 120;
    const priceFinal = price ?? 0;

    // Справочник услуг только пополняется, но не перезаписывается
    const service = await ensureService(master.id, serviceNameFinal, durationFinal, priceFinal);

    const start = new Date(startAt);
    const end = new Date(endAt);

    // F-04: мастер не может вести две записи одновременно
    if (await findMasterConflict({ masterId: master.id, start, end })) {
      return res.status(400).json({ error: 'У вас уже есть запись на это время' });
    }

    // F-04 / F-13: кресло не может быть занято записью или бронью другого мастера
    if (seatId) {
      const seatConflict = await findSeatConflict({
        seatId,
        start,
        end,
        // Своя бронь кресла не мешает: мастер арендует место для работы
        ignoreReservationsOfMasterId: master.id,
      });

      if (seatConflict) {
        return res.status(400).json({ error: seatConflictMessage(seatConflict) });
      }
    }

    const booking = await prisma.booking.create({
      data: {
        masterId: master.id,
        clientId: client.id,
        serviceId: service.id,
        seatId: seatId || null,
        startAt: start,
        endAt: end,
        duration: durationFinal,
        price: priceFinal,
        deposit: depositAmount
          ? { create: { amount: depositAmount, status: 'PENDING' } }
          : undefined,
      },
      include: { client: true, service: true, deposit: true, seat: true },
    });

    res.status(201).json({ message: 'Запись создана', booking: toBookingDto(booking) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при создании записи' });
  }
};

export const getBookings = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const bookings = await prisma.booking.findMany({
      where: { masterId: master.id },
      include: { client: true, service: true, deposit: true, seat: true },
      orderBy: { startAt: 'asc' },
    });

    res.json(bookings.map(toBookingDto));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении записей' });
  }
};

export const updateDepositStatus = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const booking = await prisma.booking.findFirst({
      where: { id: String(req.params.bookingId), masterId: master.id },
      include: { deposit: true },
    });

    if (!booking?.deposit) {
      return res.status(404).json({ error: 'Депозит для этой записи не найден' });
    }

    const deposit = await prisma.deposit.update({
      where: { id: booking.deposit.id },
      data: { status: req.body.status },
    });

    res.json({ message: 'Статус депозита обновлён', deposit });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при обновлении депозита' });
  }
};

/** Смена статуса записи (ТЗ, F-05). */
export const updateBookingStatus = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const booking = await findOwnBooking(master.id, String(req.params.bookingId));
    if (!booking) return res.status(404).json({ error: 'Запись не найдена' });

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: { status: req.body.status as $Enums.BookingStatus },
    });

    res.json({ message: 'Статус записи обновлён', status: updated.status });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при обновлении статуса записи' });
  }
};

/** Редактирование записи (ТЗ, F-03) с повторной проверкой конфликтов. */
export const updateBooking = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const booking = await findOwnBooking(master.id, String(req.params.bookingId));
    if (!booking) return res.status(404).json({ error: 'Запись не найдена' });

    const { startAt, endAt, serviceName, duration, price, depositAmount, seatId } = req.body as {
      startAt?: string;
      endAt?: string;
      serviceName?: string;
      duration?: number;
      price?: number;
      depositAmount?: number;
      seatId?: string | null;
    };

    const nextStart = startAt ? new Date(startAt) : booking.startAt;
    const nextEnd = endAt ? new Date(endAt) : booking.endAt;

    if (nextEnd <= nextStart) {
      return res.status(400).json({ error: 'Время окончания должно быть позже времени начала' });
    }

    // F-04: проверяем и занятость мастера, и занятость кресла (записи + брони)
    if (
      await findMasterConflict({
        masterId: master.id,
        start: nextStart,
        end: nextEnd,
        excludeBookingId: booking.id,
      })
    ) {
      return res.status(400).json({ error: 'У вас уже есть запись на это время' });
    }

    if (seatId) {
      const seatConflict = await findSeatConflict({
        seatId,
        start: nextStart,
        end: nextEnd,
        excludeBookingId: booking.id,
        ignoreReservationsOfMasterId: master.id,
      });

      if (seatConflict) {
        return res.status(400).json({ error: seatConflictMessage(seatConflict) });
      }
    }

    // Смена названия услуги переключает запись на другую услугу справочника,
    // но не переписывает её цену/длительность для остальных записей.
    let serviceId = booking.serviceId;
    if (serviceName && serviceName !== booking.service.name) {
      const service = await ensureService(
        master.id,
        serviceName,
        duration ?? booking.duration,
        price ?? Number(booking.price),
      );
      serviceId = service.id;
    }

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        startAt: nextStart,
        endAt: nextEnd,
        serviceId,
        ...(duration !== undefined ? { duration } : {}),
        ...(price !== undefined ? { price } : {}),
        ...(seatId !== undefined ? { seatId: seatId || null } : {}),
      },
      include: { client: true, deposit: true, service: true, seat: true },
    });

    if (depositAmount !== undefined) {
      if (updated.deposit) {
        await prisma.deposit.update({
          where: { id: updated.deposit.id },
          data: { amount: depositAmount },
        });
      } else if (depositAmount > 0) {
        await prisma.deposit.create({
          data: { bookingId: updated.id, amount: depositAmount, status: 'PENDING' },
        });
      }
    }

    res.json({ message: 'Запись обновлена', booking: toBookingDto(updated) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при редактировании записи' });
  }
};

/** Отмена записи (ТЗ, F-03). */
export const cancelBooking = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const booking = await findOwnBooking(master.id, String(req.params.bookingId));
    if (!booking) return res.status(404).json({ error: 'Запись не найдена' });

    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'CANCELLED' },
    });

    res.json({ message: 'Запись отменена', status: 'CANCELLED' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при отмене записи' });
  }
};