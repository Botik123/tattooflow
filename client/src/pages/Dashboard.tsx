import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/axios';
import { getErrorMessage } from '../lib/apiError';
import { BOOKING_STATUSES, getBookingStatus } from '../lib/bookingStatus';
import { cx } from '../lib/cx';
import {
  cleanClientName,
  formatDate,
  formatMoney,
  formatTime,
  toDateInputValue,
  toTimeInputValue,
  todayISO,
} from '../lib/format';
import type { Booking, BookingPlace, DepositStatus, Seat } from '../types';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Field, Input, Select } from '../components/ui/Field';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { Spinner } from '../components/ui/Spinner';
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  PencilIcon,
  PlusIcon,
  SeatIcon,
  StudioIcon,
  TrashIcon,
  WalletIcon,
} from '../components/ui/icons';

type Period = 'day' | 'week' | 'month';
type PlaceFilter = 'ALL' | BookingPlace;

const PERIODS: Array<{ value: Period; label: string }> = [
  { value: 'day', label: 'День' },
  { value: 'week', label: 'Неделя' },
  { value: 'month', label: 'Месяц' },
];

const PLACES: Array<{ value: PlaceFilter; label: string }> = [
  { value: 'ALL', label: 'Все' },
  { value: 'STUDIO', label: 'Студия' },
  { value: 'COWORKING', label: 'Коворкинг' },
];

const emptyForm = {
  clientName: '',
  clientPhone: '',
  serviceName: 'Тату-сеанс',
  date: '',
  time: '',
  duration: 120,
  price: 5000,
  depositAmount: 1000,
  place: 'STUDIO' as BookingPlace,
  seatId: '',
};

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

const DEPOSIT_LABELS: Record<DepositStatus, string> = {
  PENDING: 'Ожидает',
  PAID: 'Оплачен',
  REFUNDED: 'Возвращён',
};

export const Dashboard = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<Period>('week');
  const [searchParams] = useSearchParams();
  // Переход из раздела «Студия»: /dashboard?place=STUDIO сразу включает фильтр
  const [placeFilter, setPlaceFilter] = useState<PlaceFilter>(() => {
    const requested = searchParams.get('place');
    return requested === 'STUDIO' || requested === 'COWORKING' ? requested : 'ALL';
  });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ ...emptyForm });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [notice, setNotice] = useState('');
  const [pageError, setPageError] = useState('');

  // «Сегодня» фиксируем при монтировании, чтобы фильтр не прыгал между рендерами
  const [today] = useState(() => new Date());

  /** Загрузка записей для обновлений (без переключения скелетона). */
  const refreshBookings = useCallback(async () => {
    try {
      const response = await api.get<Booking[]>('/bookings');
      setBookings(response.data);
    } catch (error) {
      setPageError(getErrorMessage(error, 'Не удалось загрузить записи'));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const response = await api.get<Booking[]>('/bookings');
        if (!cancelled) setBookings(response.data);
      } catch (error) {
        if (!cancelled) setPageError(getErrorMessage(error, 'Не удалось загрузить записи'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    api
      .get<Seat[]>('/workspaces/seats')
      .then((res) => {
        if (!cancelled) setSeats(res.data);
      })
      .catch(() => {
        if (!cancelled) setSeats([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Автоскрытие уведомления об успехе
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  /** Фильтр расписания: день / неделя / месяц (ТЗ, F-01). */
  const visibleBookings = useMemo(() => {
    const dayStart = startOfDay(today);

    let from: Date;
    let to: Date;

    if (period === 'day') {
      from = dayStart;
      to = addDays(dayStart, 1);
    } else if (period === 'week') {
      const weekday = (dayStart.getDay() + 6) % 7; // понедельник = 0
      from = addDays(dayStart, -weekday);
      to = addDays(from, 7);
    } else {
      from = new Date(today.getFullYear(), today.getMonth(), 1);
      to = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    }

    return bookings
      .filter((booking) => {
        if (placeFilter !== 'ALL' && booking.place !== placeFilter) return false;

        const start = new Date(booking.startAt);
        return start >= from && start < to;
      })
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  }, [bookings, period, today, placeFilter]);

  const stats = useMemo(() => {
    const pendingDeposits = visibleBookings.filter(
      (booking) => booking.depositAmount > 0 && booking.depositStatus === 'PENDING',
    ).length;

    const revenue = visibleBookings
      .filter((booking) => booking.status === 'DONE')
      .reduce((sum, booking) => sum + booking.price, 0);

    return { total: visibleBookings.length, pendingDeposits, revenue };
  }, [visibleBookings]);

  const openCreate = (place?: BookingPlace) => {
    const nextPlace = place ?? (placeFilter === 'ALL' ? 'STUDIO' : placeFilter);

    setEditingId(null);
    setFormData({ ...emptyForm, date: todayISO(), time: '12:00', place: nextPlace });
    setFormError('');
    setIsModalOpen(true);
  };

  const openEdit = (booking: Booking) => {
    const start = new Date(booking.startAt);

    setEditingId(booking.id);
    setFormData({
      clientName: cleanClientName(booking.clientName),
      clientPhone: booking.clientPhone ?? '',
      serviceName: booking.serviceName,
      date: toDateInputValue(start),
      time: toTimeInputValue(start),
      duration: booking.duration,
      price: booking.price,
      depositAmount: booking.depositAmount,
      place: booking.place,
      seatId: booking.seatId ?? '',
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setFormError('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError('');
    setSaving(true);

    try {
      const start = new Date(`${formData.date}T${formData.time}:00`);
      const end = new Date(start.getTime() + formData.duration * 60 * 1000);

      const payload = {
        clientName: formData.clientName,
        clientPhone: formData.clientPhone,
        serviceName: formData.serviceName,
        duration: Number(formData.duration),
        startAt: start.toISOString(),
        endAt: end.toISOString(),
        price: Number(formData.price),
        depositAmount: Number(formData.depositAmount),
        place: formData.place,
        seatId: formData.place === 'COWORKING' ? formData.seatId || undefined : undefined,
      };

      if (editingId) {
        await api.patch(`/bookings/${editingId}`, payload);
        setNotice('Запись обновлена');
      } else {
        await api.post('/bookings', payload);
        setNotice('Запись создана');
      }

      closeModal();
      await refreshBookings();
    } catch (error) {
      setFormError(getErrorMessage(error, 'Не удалось сохранить запись'));
    } finally {
      setSaving(false);
    }
  };

  const handleMarkDepositPaid = async (bookingId: string) => {
    try {
      await api.patch(`/bookings/${bookingId}/deposit`, { status: 'PAID' });
      setBookings((prev) =>
        prev.map((booking) =>
          booking.id === bookingId ? { ...booking, depositStatus: 'PAID' } : booking,
        ),
      );
    } catch (error) {
      setPageError(getErrorMessage(error, 'Не удалось обновить депозит'));
    }
  };

  const handleStatusChange = async (bookingId: string, status: string) => {
    const previous = bookings;

    setBookings((prev) =>
      prev.map((booking) =>
        booking.id === bookingId ? { ...booking, status: status as Booking['status'] } : booking,
      ),
    );

    try {
      await api.patch(`/bookings/${bookingId}/status`, { status });
    } catch (error) {
      setBookings(previous);
      setPageError(getErrorMessage(error, 'Не удалось изменить статус'));
    }
  };

  const handleCancel = async (bookingId: string) => {
    if (!window.confirm('Отменить запись?')) return;

    try {
      await api.delete(`/bookings/${bookingId}`);
      setBookings((prev) =>
        prev.map((booking) =>
          booking.id === bookingId ? { ...booking, status: 'CANCELLED' } : booking,
        ),
      );
    } catch (error) {
      setPageError(getErrorMessage(error, 'Не удалось отменить запись'));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Расписание"
        description="Записи студии и коворкинга, депозиты и загрузка на ближайший период."
        actions={
          <Button icon={<PlusIcon className="size-4" />} onClick={() => openCreate()}>
            Новая запись
          </Button>
        }
      />

      {pageError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {pageError}
          <button
            type="button"
            onClick={() => setPageError('')}
            className="text-xs text-rose-300 hover:text-rose-100"
          >
            Скрыть
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
        >
          <CheckIcon className="size-4" />
          {notice}
        </div>
      )}

      {/* Фильтры: период (ТЗ, F-01) и рабочий процесс записи */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl border border-ink-700 bg-ink-850 p-1">
          {PERIODS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setPeriod(item.value)}
              className={cx(
                'rounded-lg px-4 py-1.5 text-sm transition-colors',
                period === item.value
                  ? 'bg-accent-600 font-medium text-white shadow-sm'
                  : 'text-ink-300 hover:text-ink-100',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-xl border border-ink-700 bg-ink-850 p-1">
          {PLACES.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setPlaceFilter(item.value)}
              className={cx(
                'rounded-lg px-3 py-1.5 text-sm transition-colors',
                placeFilter === item.value
                  ? 'bg-accent-600 font-medium text-white shadow-sm'
                  : 'text-ink-300 hover:text-ink-100',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Записей за период"
          value={String(stats.total)}
          icon={<CalendarIcon className="size-4" />}
        />
        <StatCard
          label="Ожидают депозит"
          value={String(stats.pendingDeposits)}
          icon={<ClockIcon className="size-4" />}
          tone="warning"
        />
        <StatCard
          label="Выручка (выполнено)"
          value={formatMoney(stats.revenue)}
          icon={<WalletIcon className="size-4" />}
          tone="success"
        />
      </div>

      <Card className="p-0">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="text-sm font-semibold text-ink-200">Записи</h2>
          <span className="text-xs text-ink-400">Всего: {visibleBookings.length}</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-400">
            <Spinner className="size-4" />
            Загрузка записей…
          </div>
        ) : visibleBookings.length === 0 ? (
          <EmptyState
            className="m-5"
            icon={<CalendarIcon className="size-5" />}
            title="Записей за период нет"
            description="Создайте первую запись или переключите период и место."
            action={
              <Button size="sm" variant="secondary" onClick={() => openCreate()}>
                Создать запись
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-y border-ink-700/70 bg-ink-900/40 text-xs uppercase tracking-wide text-ink-400">
                  <th className="px-5 py-3 font-medium">Клиент</th>
                  <th className="px-3 py-3 font-medium">Дата и время</th>
                  <th className="px-3 py-3 font-medium">Место</th>
                  <th className="px-3 py-3 font-medium">Услуга</th>
                  <th className="px-3 py-3 font-medium">Статус</th>
                  <th className="px-3 py-3 font-medium">Депозит</th>
                  <th className="px-5 py-3 text-right font-medium">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800">
                {visibleBookings.map((booking) => {
                  const meta = getBookingStatus(booking.status);

                  return (
                    <tr key={booking.id} className="transition-colors hover:bg-ink-800/40">
                      <td className="px-5 py-3">
                        <p className="font-medium text-ink-100">
                          {cleanClientName(booking.clientName)}
                        </p>
                        <p className="text-xs text-ink-400">
                          {booking.clientPhone || 'Телефон не указан'}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-ink-300">
                        <p>{formatDate(booking.startAt)}</p>
                        <p className="text-xs text-ink-400">
                          {formatTime(booking.startAt)} · {booking.duration} мин
                        </p>
                      </td>
                      <td className="px-3 py-3 text-ink-300">
                        {booking.place === 'STUDIO' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-500/10 px-2.5 py-1 text-xs font-medium text-accent-200 ring-1 ring-inset ring-accent-500/20">
                            <StudioIcon className="size-3.5" />
                            Студия
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            <SeatIcon className="size-3.5 text-ink-500" />
                            {booking.seatName || 'Коворкинг'}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-ink-200">{booking.serviceName}</p>
                        <p className="text-xs text-ink-400">{formatMoney(booking.price)}</p>
                      </td>
                      <td className="px-3 py-3">
                        {/* Смена статуса (ТЗ, F-05) */}
                        <select
                          value={booking.status}
                          onChange={(event) =>
                            handleStatusChange(booking.id, event.target.value)
                          }
                          className={cx(
                            'cursor-pointer rounded-full border-0 px-2.5 py-1 text-xs font-medium outline-none',
                            meta.badge,
                          )}
                        >
                          {BOOKING_STATUSES.map((status) => (
                            <option
                              key={status.value}
                              value={status.value}
                              className="bg-ink-850 text-ink-100"
                            >
                              {status.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3">
                        {booking.depositAmount > 0 ? (
                          booking.depositStatus === 'PENDING' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => handleMarkDepositPaid(booking.id)}
                              className="border-amber-400/30 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20"
                            >
                              {formatMoney(booking.depositAmount)}
                            </Button>
                          ) : (
                            <span className="text-xs text-ink-300">
                              {formatMoney(booking.depositAmount)}
                              <span className="text-ink-500"> · </span>
                              {DEPOSIT_LABELS[booking.depositStatus]}
                            </span>
                          )
                        ) : (
                          <span className="text-ink-500">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(booking)}
                            title="Редактировать"
                            className="rounded-lg p-2 text-ink-400 transition-colors hover:bg-ink-700 hover:text-ink-100"
                          >
                            <PencilIcon className="size-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancel(booking.id)}
                            title="Отменить запись"
                            className="rounded-lg p-2 text-ink-400 transition-colors hover:bg-rose-500/15 hover:text-rose-300"
                          >
                            <TrashIcon className="size-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={isModalOpen}
        onClose={closeModal}
        title={editingId ? 'Редактирование записи' : 'Новая запись'}
        description="Заполните данные клиента, время и параметры сеанса."
        footer={
          <>
            <Button variant="ghost" onClick={closeModal} type="button">
              Отмена
            </Button>
            <Button type="submit" form="booking-form" loading={saving}>
              {editingId ? 'Сохранить' : 'Создать'}
            </Button>
          </>
        }
      >
        {formError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-200"
          >
            {formError}
          </div>
        )}

        <form id="booking-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Имя клиента">
              <Input
                required
                value={formData.clientName}
                onChange={(event) =>
                  setFormData({ ...formData, clientName: event.target.value })
                }
              />
            </Field>
            <Field label="Телефон">
              <Input
                type="tel"
                required
                placeholder="+7 900 000-00-00"
                value={formData.clientPhone}
                onChange={(event) =>
                  setFormData({ ...formData, clientPhone: event.target.value })
                }
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Услуга">
              <Input
                required
                value={formData.serviceName}
                onChange={(event) =>
                  setFormData({ ...formData, serviceName: event.target.value })
                }
              />
            </Field>
            <Field label="Длительность, мин">
              <Input
                type="number"
                min={15}
                step={15}
                required
                value={formData.duration}
                onChange={(event) =>
                  setFormData({ ...formData, duration: Number(event.target.value) })
                }
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Дата">
              <Input
                type="date"
                required
                value={formData.date}
                onChange={(event) => setFormData({ ...formData, date: event.target.value })}
              />
            </Field>
            <Field label="Время">
              <Input
                type="time"
                required
                value={formData.time}
                onChange={(event) => setFormData({ ...formData, time: event.target.value })}
              />
            </Field>
          </div>

          <Field label="Где проходит сеанс">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, place: 'STUDIO', seatId: '' })}
                className={cx(
                  'flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors',
                  formData.place === 'STUDIO'
                    ? 'border-accent-500/40 bg-accent-500/10 text-accent-200'
                    : 'border-ink-700 text-ink-300 hover:border-ink-600 hover:text-ink-100',
                )}
              >
                <StudioIcon className="size-4" />
                Студия
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, place: 'COWORKING' })}
                className={cx(
                  'flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors',
                  formData.place === 'COWORKING'
                    ? 'border-accent-500/40 bg-accent-500/10 text-accent-200'
                    : 'border-ink-700 text-ink-300 hover:border-ink-600 hover:text-ink-100',
                )}
              >
                <SeatIcon className="size-4" />
                Коворкинг
              </button>
            </div>
          </Field>

          {formData.place === 'STUDIO' ? (
            <p className="rounded-xl border border-ink-700 bg-ink-900/60 px-3 py-2.5 text-xs text-ink-400">
              Сеанс в студии — на вашем рабочем месте, кресло коворкинга не выбирается.
              Время должно попадать в часы работы студии.
            </p>
          ) : (
            <Field label="Кресло коворкинга" hint="Занятость кресла проверяется автоматически">
              <Select
                required
                value={formData.seatId}
                onChange={(event) => setFormData({ ...formData, seatId: event.target.value })}
              >
                <option value="">Выберите кресло</option>
                {seats.map((seat) => (
                  <option key={seat.id} value={seat.id}>
                    {seat.name}
                    {seat.workspace ? ` — ${seat.workspace.name}` : ''}
                  </option>
                ))}
              </Select>
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Стоимость, ₽">
              <Input
                type="number"
                min={0}
                required
                value={formData.price}
                onChange={(event) =>
                  setFormData({ ...formData, price: Number(event.target.value) })
                }
              />
            </Field>
            <Field label="Депозит, ₽" hint="0 — без депозита">
              <Input
                type="number"
                min={0}
                required
                value={formData.depositAmount}
                onChange={(event) =>
                  setFormData({ ...formData, depositAmount: Number(event.target.value) })
                }
              />
            </Field>
          </div>
        </form>
      </Modal>
    </div>
  );
};

/** Карточка показателя с иконкой. */
const StatCard = ({
  label,
  value,
  icon,
  tone = 'accent',
}: {
  label: string;
  value: string;
  icon: ReactNode;
  tone?: 'accent' | 'warning' | 'success';
}) => {
  const tones = {
    accent: 'text-accent-300 bg-accent-500/10 ring-accent-500/20',
    warning: 'text-amber-300 bg-amber-400/10 ring-amber-400/20',
    success: 'text-emerald-300 bg-emerald-400/10 ring-emerald-400/20',
  };

  return (
    <Card className="flex items-center gap-4">
      <span
        className={cx(
          'flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
          tones[tone],
        )}
      >
        {icon}
      </span>
      <div>
        <p className="text-xs uppercase tracking-wide text-ink-400">{label}</p>
        <p className="mt-0.5 text-xl font-semibold text-ink-100">{value}</p>
      </div>
    </Card>
  );
};