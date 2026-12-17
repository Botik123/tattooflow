import { Response } from 'express';
import type { $Enums } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { resolveMaster } from '../lib/master';
import { AuthRequest } from '../middleware/auth';

/**
 * Отменённые записи и неявки не считаются состоявшимися сеансами:
 * они есть в истории, но не входят в счёт и статистику клиента.
 */
const BILLABLE_STATUSES: $Enums.BookingStatus[] = ['PLANNED', 'CONFIRMED', 'DONE'];

/** Записи клиента, участвующие в подсчёте суммы и количества сеансов. */
const billableBookings = <T extends { status: $Enums.BookingStatus }>(bookings: T[]) =>
  bookings.filter((booking) => BILLABLE_STATUSES.includes(booking.status));

/**
 * База клиентов мастера (ТЗ, F-06 / F-08).
 * Клиент считается «своим», если у него есть хотя бы одна запись у мастера.
 */
export const getClients = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const clients = await prisma.client.findMany({
      where: {
        bookings: { some: { masterId: master.id } },
        ...(q
          ? {
              OR: [
                { phone: { contains: q, mode: 'insensitive' } },
                { notes: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        bookings: {
          where: { masterId: master.id },
          orderBy: { startAt: 'desc' },
        },
      },
      orderBy: { id: 'asc' },
    });

    res.json(
      clients.map((c) => {
        const visits = billableBookings(c.bookings);

        return {
          id: c.id,
          phone: c.phone,
          social: c.social,
          notes: c.notes,
          sessionsCount: visits.length,
          // Записи отсортированы по убыванию: первая — самый последний визит
          lastVisitAt: visits[0]?.startAt ?? null,
          totalSpent: visits.reduce((sum, booking) => sum + Number(booking.price), 0),
        };
      }),
    );
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении клиентов' });
  }
};

/** Карточка клиента с историей сеансов и теми же агрегатами, что и в списке. */
export const getClientById = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const client = await prisma.client.findFirst({
      where: { id: String(req.params.clientId), bookings: { some: { masterId: master.id } } },
      include: {
        bookings: {
          where: { masterId: master.id },
          include: { service: true, deposit: true, seat: true },
          orderBy: { startAt: 'desc' },
        },
      },
    });

    if (!client) return res.status(404).json({ error: 'Клиент не найден' });

    const visits = billableBookings(client.bookings);

    res.json({
      id: client.id,
      phone: client.phone,
      social: client.social,
      notes: client.notes,
      sessionsCount: visits.length,
      lastVisitAt: visits[0]?.startAt ?? null,
      totalSpent: visits.reduce((sum, booking) => sum + Number(booking.price), 0),
      sessions: client.bookings.map((b) => ({
        id: b.id,
        serviceName: b.service.name,
        // Цена и длительность — из записи, а не из справочника услуг
        price: Number(b.price),
        duration: b.duration,
        startAt: b.startAt,
        endAt: b.endAt,
        status: b.status,
        place: b.place,
        seatName: b.seat?.name ?? null,
        depositAmount: b.deposit ? Number(b.deposit.amount) : 0,
        depositStatus: b.deposit?.status ?? 'PENDING',
      })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении карточки клиента' });
  }
};