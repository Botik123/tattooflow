import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { resolveMaster } from '../lib/master';
import {
  collectSeatBusyIntervals,
  findMasterConflict,
  findSeatConflict,
  seatConflictMessage,
} from '../lib/schedule';
import { AuthRequest } from '../middleware/auth';
import { dayWindow, getFreeSlots, getSlotGrid, hasConflict } from '../utils/slots';

/**
 * Демо-данные: при первом запуске на пустой БД создаём коворкинг с тремя креслами,
 * чтобы раздел «Коворкинг» не выглядел пустым.
 */
const ensureDefaultWorkspace = async () => {
  const workspace = await prisma.workspace.create({
    data: {
      name: 'Коворкинг «Чернильница»',
      seats: {
        create: [{ name: 'Кресло №1' }, { name: 'Кресло №2' }, { name: 'Кресло №3' }],
      },
    },
  });

  return workspace;
};

export const getSeats = async (_req: AuthRequest, res: Response) => {
  try {
    let seats = await prisma.seat.findMany({ include: { workspace: true }, orderBy: { name: 'asc' } });

    if (seats.length === 0) {
      await ensureDefaultWorkspace();
      seats = await prisma.seat.findMany({ include: { workspace: true }, orderBy: { name: 'asc' } });
    }

    res.json(seats);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении кресел' });
  }
};

/**
 * Свободные слоты одного кресла на день (ТЗ, F-12 / 6.2).
 */
export const getSeatSlots = async (req: AuthRequest, res: Response) => {
  try {
    const seatId = String(req.params.seatId);
    const rawDate = typeof req.query.date === 'string' ? req.query.date : undefined;

    const seat = await prisma.seat.findUnique({ where: { id: seatId }, include: { workspace: true } });
    if (!seat) return res.status(404).json({ error: 'Кресло не найдено' });

    const day = rawDate ? new Date(`${rawDate}T00:00:00`) : new Date();
    if (Number.isNaN(day.getTime())) {
      return res.status(400).json({ error: 'Некорректная дата' });
    }

    const { start, end } = dayWindow(day);
    const busy = await collectSeatBusyIntervals([seatId], start, end);

    res.json({
      seatId: seat.id,
      seatName: seat.name,
      workspaceName: seat.workspace.name,
      date: rawDate ?? day.toISOString().slice(0, 10),
      busy: busy.map(({ start: slotStart, end: slotEnd }) => ({
        start: slotStart,
        end: slotEnd,
      })),
      freeSlots: getFreeSlots(start, end, busy, 60),
      grid: getSlotGrid(start, end, busy, 60),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при расчёте свободных слотов' });
  }
};

/**
 * Сетка «кресла × время» на день (ТЗ, 4.2 / F-14).
 */
export const getWorkspaceDay = async (req: AuthRequest, res: Response) => {
  try {
    const rawDate = typeof req.query.date === 'string' ? req.query.date : undefined;
    const day = rawDate ? new Date(`${rawDate}T00:00:00`) : new Date();
    if (Number.isNaN(day.getTime())) {
      return res.status(400).json({ error: 'Некорректная дата' });
    }

    const { start, end } = dayWindow(day);

    const workspaces = await prisma.workspace.findMany({
      include: { seats: { orderBy: { name: 'asc' } } },
      orderBy: { name: 'asc' },
    });

    const seats = workspaces.flatMap((w) => w.seats.map((s) => ({ seat: s, workspaceName: w.name })));
    const busy = await collectSeatBusyIntervals(seats.map((s) => s.seat.id), start, end);
    const grid = getSlotGrid(start, end, [], 60);

    res.json({
      date: rawDate ?? day.toISOString().slice(0, 10),
      grid,
      seats: seats.map(({ seat, workspaceName }) => ({
        seatId: seat.id,
        seatName: seat.name,
        workspaceName,
        slots: grid.map((slot) => ({
          start: slot.start,
          busy: hasConflict(slot, busy.filter((b) => b.seatId === seat.id)),
        })),
      })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при загрузке расписания коворкинга' });
  }
};

/**
 * Бронирование кресла мастером на слот с проверкой занятости (ТЗ, F-13).
 */
export const reserveSeat = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const seatId = String(req.params.seatId);
    const { startAt, endAt } = req.body as { startAt: string; endAt: string };

    const seat = await prisma.seat.findUnique({ where: { id: seatId } });
    if (!seat) return res.status(404).json({ error: 'Кресло не найдено' });

    const start = new Date(startAt);
    const end = new Date(endAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return res.status(400).json({ error: 'Некорректный интервал времени' });
    }

    // F-04: мастер не может быть в двух местах одновременно
    if (await findMasterConflict({ masterId: master.id, start, end })) {
      return res.status(409).json({ error: 'У вас уже есть запись на это время' });
    }

    // F-04 / F-13: кресло может быть занято записью или чужой бронью
    const seatConflict = await findSeatConflict({ seatId, start, end });
    if (seatConflict) {
      return res.status(409).json({ error: seatConflictMessage(seatConflict) });
    }

    const reservation = await prisma.seatReservation.create({
      data: { seatId, masterId: master.id, startAt: start, endAt: end },
    });

    res.status(201).json({ message: 'Кресло забронировано', reservation });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при бронировании кресла' });
  }
};