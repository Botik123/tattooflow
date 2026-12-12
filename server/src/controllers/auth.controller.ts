import { Response } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { generateTokens, verifyRefreshToken } from '../utils/jwt';

type UserRole = 'MASTER' | 'CLIENT' | 'ADMIN';

/**
 * Регистрация (ТЗ, F-19). Тело запроса уже прошло validate(registerSchema).
 */
export const register = async (req: AuthRequest, res: Response) => {
  try {
    const { email, password, role } = req.body as {
      email: string;
      password: string;
      role: UserRole;
    };

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      res.status(400).json({ error: 'Пользователь с таким email уже существует' });
      return;
    }

    const user = await prisma.user.create({
      data: {
        email,
        password: await bcrypt.hash(password, 10),
        role,
      },
    });

    // Профиль мастера/клиента создаём сразу, чтобы он был доступен в ЛК
    if (user.role === 'MASTER') {
      await prisma.master.create({ data: { userId: user.id } });
    } else if (user.role === 'CLIENT') {
      await prisma.client.create({ data: { userId: user.id } });
    }

    const tokens = generateTokens(user.id, user.role);

    res.status(201).json({
      message: 'Пользователь успешно зарегистрирован',
      user: { id: user.id, email: user.email, role: user.role },
      ...tokens,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при регистрации' });
  }
};

/**
 * Вход по email/паролю (ТЗ, F-19).
 */
export const login = async (req: AuthRequest, res: Response) => {
  try {
    const { email, password } = req.body as { email: string; password: string };

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      res.status(401).json({ error: 'Неверный email или пароль' });
      return;
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      res.status(401).json({ error: 'Неверный email или пароль' });
      return;
    }

    const tokens = generateTokens(user.id, user.role);

    res.json({
      message: 'Вход выполнен успешно',
      user: { id: user.id, email: user.email, role: user.role },
      ...tokens,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при входе' });
  }
};

/**
 * Обновление пары токенов по refresh-токену.
 * ТЗ, п. 5.2 / 5.5 — «JWT с истечением срока и refresh-токеном».
 */
export const refresh = async (req: AuthRequest, res: Response) => {
  try {
    const { refreshToken } = req.body as { refreshToken: string };

    let payload: { userId: string; role: string };
    try {
      payload = verifyRefreshToken(refreshToken) as { userId: string; role: string };
    } catch {
      res.status(401).json({ error: 'Refresh-токен недействителен или истёк' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user) {
      res.status(401).json({ error: 'Пользователь не найден' });
      return;
    }

    const tokens = generateTokens(user.id, user.role);

    res.json({
      user: { id: user.id, email: user.email, role: user.role },
      ...tokens,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ошибка при обновлении токена' });
  }
};

/**
 * Текущий пользователь — восстановление сессии и данных профиля мастера (F-21).
 */
export const me = async (req: AuthRequest, res: Response) => {
  const userId = req.user?.userId;
  if (!userId) {
    res.status(401).json({ error: 'Неавторизован' });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { master: true },
  });

  if (!user) {
    res.status(404).json({ error: 'Пользователь не найден' });
    return;
  }

  res.json({
    id: user.id,
    email: user.email,
    role: user.role,
    master: user.master
      ? {
          id: user.master.id,
          bio: user.master.bio,
          portfolio: user.master.portfolio,
          socials: user.master.socials,
          priceList: user.master.priceList,
        }
      : null,
  });
};