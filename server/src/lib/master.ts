import { Response } from 'express';
import type { Master } from '@prisma/client';
import { prisma } from './prisma';
import { AuthRequest } from '../middleware/auth';

/**
 * Возвращает профиль мастера текущего пользователя.
 * Если пользователь не авторизован или профиля нет — сам отправляет
 * ответ 401/404 и возвращает null, чтобы вызывающий код просто вышел.
 */
export const resolveMaster = async (req: AuthRequest, res: Response): Promise<Master | null> => {
  const userId = req.user?.userId;

  if (!userId) {
    res.status(401).json({ error: 'Неавторизован' });
    return null;
  }

  const master = await prisma.master.findUnique({ where: { userId } });

  if (!master) {
    res.status(404).json({ error: 'Профиль мастера не найден' });
    return null;
  }

  return master;
};