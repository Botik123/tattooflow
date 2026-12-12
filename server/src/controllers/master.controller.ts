import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { resolveMaster } from '../lib/master';
import { AuthRequest } from '../middleware/auth';

/** Профиль мастера: bio, портфолио, соцсети, прайс (ТЗ, F-20). */
export const getProfile = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const user = await prisma.user.findUnique({
      where: { id: master.userId },
      select: { email: true },
    });

    res.json({
      email: user?.email ?? '',
      bio: master.bio ?? '',
      portfolio: master.portfolio,
      priceList: master.priceList ?? {},
      socials: master.socials ?? {},
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при получении профиля' });
  }
};

export const updateProfile = async (req: AuthRequest, res: Response) => {
  try {
    const master = await resolveMaster(req, res);
    if (!master) return;

    const { bio, portfolio, priceList, socials } = req.body;

    // Обновляем только переданные поля, чтобы не затереть остальные
    const updated = await prisma.master.update({
      where: { id: master.id },
      data: {
        ...(bio !== undefined ? { bio } : {}),
        ...(portfolio !== undefined ? { portfolio } : {}),
        ...(priceList !== undefined ? { priceList } : {}),
        ...(socials !== undefined ? { socials } : {}),
      },
    });

    res.json({ message: 'Профиль обновлён', master: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при обновлении профиля' });
  }
};