import type { Studio } from '@prisma/client';
import { prisma } from './prisma';

/** Настройки студии по умолчанию при первом обращении мастера. */
export const DEFAULT_STUDIO = {
  name: 'Моя студия',
  openAt: '09:00',
  closeAt: '22:00',
} as const;

/**
 * Студия мастера. Создаётся автоматически при первом обращении:
 * у каждого мастера своя студия (1:1).
 */
export const ensureStudio = async (masterId: string): Promise<Studio> => {
  const existing = await prisma.studio.findUnique({ where: { masterId } });
  if (existing) return existing;

  return prisma.studio.create({
    data: { masterId, ...DEFAULT_STUDIO },
  });
};

/** "ЧЧ:ММ" -> минуты от начала суток; null при неверном формате. */
export const timeToMinutes = (value: string): number | null => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return null;

  return Number(match[1]) * 60 + Number(match[2]);
};

/** Валидны ли часы работы: оба в формате ЧЧ:ММ и открытие раньше закрытия. */
export const isValidStudioHours = (openAt: string, closeAt: string): boolean => {
  const open = timeToMinutes(openAt);
  const close = timeToMinutes(closeAt);

  return open !== null && close !== null && open < close;
};

/**
 * Попадает ли сеанс в часы работы студии.
 * Сеанс в студии должен начинаться и заканчиваться в один день.
 */
export const isWithinStudioHours = (
  studio: Pick<Studio, 'openAt' | 'closeAt'>,
  start: Date,
  end: Date,
): boolean => {
  if (start.toDateString() !== end.toDateString()) return false;

  const open = timeToMinutes(studio.openAt);
  const close = timeToMinutes(studio.closeAt);
  if (open === null || close === null) return true;

  const startMinutes = start.getHours() * 60 + start.getMinutes();
  const endMinutes = end.getHours() * 60 + end.getMinutes();

  return startMinutes >= open && endMinutes <= close;
};

/** Понятное сообщение о нарушении часов работы студии. */
export const studioHoursMessage = (studio: Pick<Studio, 'openAt' | 'closeAt'>): string =>
  `Студия работает с ${studio.openAt} до ${studio.closeAt} — выберите время внутри этих часов`;

/** Границы рабочего дня студии для указанной даты. */
export const studioDayWindow = (studio: Pick<Studio, 'openAt' | 'closeAt'>, date: Date) => {
  const open = timeToMinutes(studio.openAt) ?? 9 * 60;
  const close = timeToMinutes(studio.closeAt) ?? 22 * 60;

  const start = new Date(date);
  start.setHours(Math.floor(open / 60), open % 60, 0, 0);

  const end = new Date(date);
  end.setHours(Math.floor(close / 60), close % 60, 0, 0);

  return { start, end };
};

/**
 * Идемпотентный бэкфилл для БД, обновлённых с прежней версии:
 * записи с креслом всегда относятся к коворкингу.
 */
export const backfillBookingPlaces = async () => {
  await prisma.booking.updateMany({
    where: { seatId: { not: null }, place: 'STUDIO' },
    data: { place: 'COWORKING' },
  });
};