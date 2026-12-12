import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { resolveMaster } from '../lib/master';
import { AuthRequest } from '../middleware/auth';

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
          include: { service: true, deposit: true },
          orderBy: { startAt: 'desc' },
        },
      },
      orderBy: { id: 'asc' },
    });

    res.json(
      clients.map((c) => ({
        id: c.id,
        phone: c.phone,
        social: c.social,
        notes: c.notes,
        sessionsCount: c.bookings.length,
        lastVisitAt: c.bookings[0]?.startAt ?? null,
        totalSpent: c.bookings.reduce((sum, b) => sum + Number(b.service.price), 0),
      })),
    );
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении клиентов' });
  }
};

/** Карточка клиента с историей сеансов (ТЗ, F-06). */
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

    res.json({
      id: client.id,
      phone: client.phone,
      social: client.social,
      notes: client.notes,
      sessions: client.bookings.map((b) => ({
        id: b.id,
        serviceName: b.service.name,
        price: Number(b.service.price),
        startAt: b.startAt,
        endAt: b.endAt,
        status: b.status,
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