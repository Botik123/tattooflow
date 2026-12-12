import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';

export const createBooking = async (req: AuthRequest, res: Response) => {
  try {
    const { clientName, clientPhone, startAt, endAt, serviceName, price, depositAmount } = req.body;
    const userId = req.user?.userId;

    if (!userId) return res.status(401).json({ error: 'Неавторизован' });

    const master = await prisma.master.findUnique({ where: { userId } });
    
    if (!master) {
      const newMaster = await prisma.master.create({ data: { userId } });
      return res.status(201).json({ message: 'Профиль мастера создан, попробуйте снова', masterId: newMaster.id });
    }

    let client = await prisma.client.findFirst({ where: { phone: clientPhone } });

    if (!client) {
      const clientUser = await prisma.user.create({
        data: {
          email: `${clientPhone}@temp.client`,
          password: 'temp_password',
          role: 'CLIENT',
          client: {
            create: {
              phone: clientPhone,
              notes: `Создан автоматически: ${clientName}`
            }
          }
        },
        include: { client: true }
      });
      client = clientUser.client;
    }

    const service = await prisma.service.create({
      data: {
        name: serviceName || 'Тату-сеанс',
        duration: 120,
        price: price || 5000,
        masterId: master.id
      }
    });

    const conflict = await prisma.booking.findFirst({
      where: {
        masterId: master.id,
        status: { notIn: ['CANCELLED', 'NO_SHOW'] },
        startAt: { lt: new Date(endAt) },
        endAt: { gt: new Date(startAt) }
      }
    });

    if (conflict) {
      await prisma.service.delete({ where: { id: service.id } });
      return res.status(400).json({ error: 'На это время у вас уже есть запись' });
    }

    const booking = await prisma.booking.create({
      data: {
        masterId: master.id,
        clientId: client!.id,
        serviceId: service.id,
        startAt: new Date(startAt),
        endAt: new Date(endAt),
        status: 'PLANNED',
        deposit: depositAmount ? {
          create: {
            amount: depositAmount,
            status: 'PENDING'
          }
        } : undefined
      },
      include: { deposit: true }
    });

    res.status(201).json({ message: 'Запись создана', booking });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при создании записи' });
  }
};

export const getBookings = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: 'Неавторизован' });

    const master = await prisma.master.findUnique({ where: { userId } });
    if (!master) return res.status(404).json({ error: 'Профиль мастера не найден' });

    const bookings = await prisma.booking.findMany({
      where: { masterId: master.id },
      include: {
        client: { include: { user: true } },
        service: true,
        deposit: true,
      },
      orderBy: { startAt: 'asc' },
    });

    const formattedBookings = bookings.map(b => ({
      id: b.id,
      clientName: b.client.notes || 'Без имени',
      clientPhone: b.client.phone,
      serviceName: b.service.name,
      price: b.service.price,
      startAt: b.startAt,
      endAt: b.endAt,
      status: b.status,
      depositAmount: b.deposit?.amount || 0,
      depositStatus: b.deposit?.status || 'PENDING',
    }));

    res.json(formattedBookings);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении записей' });
  }
};

export const updateDepositStatus = async (req: AuthRequest, res: Response) => {
  try {
    const bookingId = String(req.params.bookingId);
    const { status } = req.body; 
    const userId = req.user?.userId;

    if (!userId) return res.status(401).json({ error: 'Неавторизован' });

    const master = await prisma.master.findUnique({ where: { userId } });
    if (!master) return res.status(404).json({ error: 'Мастер не найден' });

    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, masterId: master.id },
      include: { deposit: true }
    });

    if (!booking || !booking.deposit) {
      return res.status(404).json({ error: 'Депозит для этой записи не найден' });
    }

    
    const updatedDeposit = await prisma.deposit.update({
      where: { id: booking.deposit.id },
      data: { status }
    });

    res.json({ message: 'Статус депозита обновлен', deposit: updatedDeposit });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при обновлении депозита' });
  }
};