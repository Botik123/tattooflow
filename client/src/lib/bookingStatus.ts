/** Статусы записи: подписи и цвета бейджей (ТЗ, F-05). */

export interface BookingStatusMeta {
  value: string;
  label: string;
  /** Классы бейджа: фон + текст. */
  badge: string;
  /** Цвет точки-индикатора. */
  dot: string;
}

export const BOOKING_STATUSES: BookingStatusMeta[] = [
  {
    value: 'PLANNED',
    label: 'Запланирована',
    badge: 'bg-amber-400/10 text-amber-300 ring-1 ring-inset ring-amber-400/20',
    dot: 'bg-amber-400',
  },
  {
    value: 'CONFIRMED',
    label: 'Подтверждена',
    badge: 'bg-sky-400/10 text-sky-300 ring-1 ring-inset ring-sky-400/20',
    dot: 'bg-sky-400',
  },
  {
    value: 'DONE',
    label: 'Выполнена',
    badge: 'bg-emerald-400/10 text-emerald-300 ring-1 ring-inset ring-emerald-400/20',
    dot: 'bg-emerald-400',
  },
  {
    value: 'CANCELLED',
    label: 'Отменена',
    badge: 'bg-ink-500/20 text-ink-300 ring-1 ring-inset ring-ink-500/30',
    dot: 'bg-ink-400',
  },
  {
    value: 'NO_SHOW',
    label: 'Неявка',
    badge: 'bg-rose-400/10 text-rose-300 ring-1 ring-inset ring-rose-400/20',
    dot: 'bg-rose-400',
  },
];

export const DEPOSIT_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Ожидает',
  PAID: 'Оплачен',
  REFUNDED: 'Возвращён',
};

const FALLBACK: BookingStatusMeta = {
  value: '',
  label: '—',
  badge: 'bg-ink-500/20 text-ink-300 ring-1 ring-inset ring-ink-500/30',
  dot: 'bg-ink-400',
};

export const getBookingStatus = (value: string): BookingStatusMeta =>
  BOOKING_STATUSES.find((s) => s.value === value) ?? { ...FALLBACK, value, label: value };