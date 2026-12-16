import { z } from 'zod';

/**
 * Схемы валидации входных данных (ТЗ, п. 5.5 — «валидация входных данных»).
 * Zod отсекает мусорные запросы до обращения к БД.
 */

export const roleSchema = z.enum(['MASTER', 'CLIENT', 'ADMIN']);

export const bookingStatusSchema = z.enum(['PLANNED', 'CONFIRMED', 'DONE', 'CANCELLED', 'NO_SHOW']);

export const depositStatusSchema = z.enum(['PENDING', 'PAID', 'REFUNDED']);

/** ISO-строка даты/времени; принимаются и UTC (Z), и смещение. */
const isoDateTime = z.iso.datetime({ offset: true });

export const registerSchema = z.object({
  email: z.email('Некорректный email'),
  password: z.string().min(6, 'Пароль должен быть не короче 6 символов'),
  role: roleSchema.default('CLIENT'),
});

export const loginSchema = z.object({
  email: z.email('Некорректный email'),
  password: z.string().min(1, 'Введите пароль'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Отсутствует refresh-токен'),
});

/** Базовая схема записи без refine, чтобы её можно было сделать partial(). */
const bookingObjectSchema = z.object({
  clientName: z.string().trim().min(2, 'Укажите имя клиента'),
  clientPhone: z.string().trim().min(5, 'Укажите телефон клиента'),
  serviceName: z.string().trim().min(1).default('Тату-сеанс'),
  duration: z.number().int().min(15).max(1440).default(120),
  startAt: isoDateTime,
  endAt: isoDateTime,
  price: z.number().nonnegative().default(0),
  depositAmount: z.number().nonnegative().default(0),
  seatId: z.string().trim().min(1).optional(),
});

const endAfterStart = (data: { startAt?: string; endAt?: string }) =>
  !data.startAt || !data.endAt || new Date(data.endAt).getTime() > new Date(data.startAt).getTime();

export const createBookingSchema = bookingObjectSchema.refine(endAfterStart, {
  message: 'Время окончания должно быть позже времени начала',
  path: ['endAt'],
});

export const updateBookingSchema = bookingObjectSchema.partial();

export const reserveSeatSchema = z
  .object({
    startAt: isoDateTime,
    endAt: isoDateTime,
  })
  .refine((data) => new Date(data.endAt).getTime() > new Date(data.startAt).getTime(), {
    message: 'Время окончания должно быть позже времени начала',
    path: ['endAt'],
  });

export const updateStatusSchema = z.object({
  status: bookingStatusSchema,
});

export const updateDepositSchema = z.object({
  status: depositStatusSchema,
});

export const updateProfileSchema = z.object({
  bio: z.string().max(2000).optional(),
  portfolio: z.array(z.string().trim().min(1)).max(50).optional(),
  socials: z.record(z.string(), z.string()).optional(),
  priceList: z.record(z.string(), z.number().nonnegative()).optional(),
});

export const createSeatSchema = z.object({
  name: z.string().trim().min(1, 'Укажите название кресла').max(80, 'Название слишком длинное'),
});