import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/axios';
import { getErrorMessage } from '../lib/apiError';
import { cx } from '../lib/cx';
import { cleanClientName, formatMoney, formatTime, todayISO } from '../lib/format';
import type { StudioResponse, StudioSchedule } from '../types';
import { StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Field, Input, Textarea } from '../components/ui/Field';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { Spinner } from '../components/ui/Spinner';
import {
  CalendarIcon,
  CheckIcon,
  PlusIcon,
  StudioIcon,
  UsersIcon,
  WalletIcon,
} from '../components/ui/icons';

const emptyBooking = {
  clientName: '',
  clientPhone: '',
  serviceName: 'Тату-сеанс',
  date: '',
  time: '12:00',
  duration: 120,
  price: 5000,
  depositAmount: 1000,
};

/**
 * Рабочий процесс студии мастера: профиль студии, часы работы и расписание
 * сеансов на своём месте — без кресла коворкинга (ТЗ, F-02 / F-21).
 */
export const Studio = () => {
  const navigate = useNavigate();

  const [studioData, setStudioData] = useState<StudioResponse | null>(null);
  const [schedule, setSchedule] = useState<StudioSchedule | null>(null);
  const [date, setDate] = useState(todayISO);

  const [loading, setLoading] = useState(true);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [profile, setProfile] = useState({
    name: '',
    address: '',
    description: '',
    openAt: '09:00',
    closeAt: '22:00',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingForm, setBookingForm] = useState({ ...emptyBooking });
  const [bookingError, setBookingError] = useState('');
  const [savingBooking, setSavingBooking] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Профиль студии
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const response = await api.get<StudioResponse>('/studio');
        if (cancelled) return;

        setStudioData(response.data);
        setProfile({
          name: response.data.studio.name,
          address: response.data.studio.address ?? '',
          description: response.data.studio.description ?? '',
          openAt: response.data.studio.openAt,
          closeAt: response.data.studio.closeAt,
        });
        setError('');
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err, 'Не удалось загрузить студию'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // Расписание студии на выбранную дату
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const response = await api.get<StudioSchedule>('/studio/schedule', {
          params: { date },
        });
        if (!cancelled) setSchedule(response.data);
      } catch (err) {
        if (!cancelled) {
          setError(getErrorMessage(err, 'Не удалось загрузить расписание студии'));
        }
      } finally {
        if (!cancelled) setScheduleLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [date, reloadKey]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSavingProfile(true);

    try {
      const response = await api.put('/studio', {
        name: profile.name.trim(),
        address: profile.address.trim() || null,
        description: profile.description.trim() || null,
        openAt: profile.openAt,
        closeAt: profile.closeAt,
      });

      setStudioData((prev) => (prev ? { ...prev, studio: response.data.studio } : prev));
      setNotice('Настройки студии сохранены');
      setScheduleLoading(true);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setError(getErrorMessage(err, 'Не удалось сохранить настройки студии'));
    } finally {
      setSavingProfile(false);
    }
  };

  const openBooking = () => {
    setBookingForm({ ...emptyBooking, date });
    setBookingError('');
    setBookingOpen(true);
  };

  const handleCreateBooking = async (event: FormEvent) => {
    event.preventDefault();
    setBookingError('');
    setSavingBooking(true);

    try {
      const start = new Date(`${bookingForm.date}T${bookingForm.time}:00`);
      const end = new Date(start.getTime() + Number(bookingForm.duration) * 60 * 1000);

      await api.post('/bookings', {
        clientName: bookingForm.clientName,
        clientPhone: bookingForm.clientPhone,
        serviceName: bookingForm.serviceName,
        duration: Number(bookingForm.duration),
        startAt: start.toISOString(),
        endAt: end.toISOString(),
        price: Number(bookingForm.price),
        depositAmount: Number(bookingForm.depositAmount),
        // Явно указываем студийный рабочий процесс: без кресла коворкинга
        place: 'STUDIO',
      });

      setBookingOpen(false);
      setNotice('Запись в студии создана');
      setScheduleLoading(true);
      setDate(bookingForm.date);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setBookingError(getErrorMessage(err, 'Не удалось создать запись в студии'));
    } finally {
      setSavingBooking(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-400">
        <Spinner className="size-4" />
        Загрузка студии…
      </div>
    );
  }

  const stats = studioData?.stats;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Студия"
        description="Отдельный рабочий процесс: сеансы на вашем рабочем месте, без кресла коворкинга."
        actions={
          <Button icon={<PlusIcon className="size-4" />} onClick={openBooking}>
            Новая запись в студии
          </Button>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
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

      {stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StudioStatCard
            label="Сеансов в студии"
            value={String(stats.bookingsCount)}
            icon={<StudioIcon className="size-4" />}
          />
          <StudioStatCard
            label="Ближайших"
            value={String(stats.upcomingCount)}
            icon={<CalendarIcon className="size-4" />}
          />
          <StudioStatCard
            label="Выручка студии"
            value={formatMoney(stats.revenue)}
            icon={<WalletIcon className="size-4" />}
            tone="success"
          />
          <StudioStatCard
            label="Клиентов"
            value={String(stats.clientsCount)}
            icon={<UsersIcon className="size-4" />}
          />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        {/* Профиль и часы работы студии */}
        <Card className="space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-ink-200">Профиль студии</h2>
            <p className="mt-0.5 text-xs text-ink-400">
              Название, адрес и часы работы — сеансы в студии можно ставить только внутри них.
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <Field label="Название студии">
              <Input
                required
                value={profile.name}
                onChange={(event) => setProfile({ ...profile, name: event.target.value })}
              />
            </Field>

            <Field label="Адрес" hint="Необязательно">
              <Input
                placeholder="г. Москва, ул. Примерная, 1"
                value={profile.address}
                onChange={(event) => setProfile({ ...profile, address: event.target.value })}
              />
            </Field>

            <Field label="Описание" hint="Необязательно">
              <Textarea
                placeholder="О студии, оборудовании, правилах"
                value={profile.description}
                onChange={(event) => setProfile({ ...profile, description: event.target.value })}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Открытие">
                <Input
                  type="time"
                  required
                  value={profile.openAt}
                  onChange={(event) => setProfile({ ...profile, openAt: event.target.value })}
                />
              </Field>
              <Field label="Закрытие">
                <Input
                  type="time"
                  required
                  value={profile.closeAt}
                  onChange={(event) => setProfile({ ...profile, closeAt: event.target.value })}
                />
              </Field>
            </div>

            <Button type="submit" loading={savingProfile}>
              Сохранить настройки
            </Button>
          </form>
        </Card>

        {/* Расписание студии */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-ink-200">Расписание студии</h2>
              {schedule && (
                <p className="mt-0.5 text-xs text-ink-400">
                  Рабочие часы: {schedule.openAt}–{schedule.closeAt}
                </p>
              )}
            </div>
            <Input
              type="date"
              value={date}
              onChange={(event) => {
                setScheduleLoading(true);
                setDate(event.target.value);
              }}
              aria-label="Дата расписания студии"
              className="w-auto"
            />
          </div>

          {scheduleLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-ink-400">
              <Spinner className="size-4" />
              Загрузка расписания…
            </div>
          ) : !schedule || schedule.bookings.length === 0 ? (
            <EmptyState
              icon={<StudioIcon className="size-5" />}
              title="На этот день записей в студии нет"
              description="Создайте запись — она попадёт в студийный процесс без кресла коворкинга."
              action={
                <Button size="sm" variant="secondary" onClick={openBooking}>
                  Создать запись в студии
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-ink-800">
              {schedule.bookings.map((booking) => (
                <li
                  key={booking.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-medium text-ink-100">
                      {formatTime(booking.startAt)}–{formatTime(booking.endAt)} ·{' '}
                      {cleanClientName(booking.clientName)}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-400">
                      {booking.serviceName} · {booking.duration} мин ·{' '}
                      {formatMoney(booking.price)}
                    </p>
                  </div>
                  <StatusBadge status={booking.status} />
                </li>
              ))}
            </ul>
          )}

          {schedule && (
            <div className="border-t border-ink-700/60 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-ink-400">
                  Свободные часы
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/dashboard?place=STUDIO')}
                  className="text-xs text-accent-300 transition-colors hover:text-accent-200"
                >
                  Все записи студии →
                </button>
              </div>

              {schedule.freeSlots.length === 0 ? (
                <p className="mt-2 text-xs text-ink-400">Свободных слотов на этот день нет.</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {schedule.freeSlots.map((slot) => (
                    <span
                      key={slot}
                      className="rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-200 ring-1 ring-inset ring-emerald-500/20"
                    >
                      {formatTime(slot)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
        title="Новая запись в студии"
        description="Сеанс на вашем рабочем месте — кресло коворкинга не требуется."
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setBookingOpen(false)}>
              Отмена
            </Button>
            <Button type="submit" form="studio-booking-form" loading={savingBooking}>
              Создать
            </Button>
          </>
        }
      >
        {bookingError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-200"
          >
            {bookingError}
          </div>
        )}

        <form id="studio-booking-form" onSubmit={handleCreateBooking} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Имя клиента">
              <Input
                required
                value={bookingForm.clientName}
                onChange={(event) =>
                  setBookingForm({ ...bookingForm, clientName: event.target.value })
                }
              />
            </Field>
            <Field label="Телефон">
              <Input
                type="tel"
                required
                placeholder="+7 900 000-00-00"
                value={bookingForm.clientPhone}
                onChange={(event) =>
                  setBookingForm({ ...bookingForm, clientPhone: event.target.value })
                }
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Услуга">
              <Input
                required
                value={bookingForm.serviceName}
                onChange={(event) =>
                  setBookingForm({ ...bookingForm, serviceName: event.target.value })
                }
              />
            </Field>
            <Field label="Длительность, мин">
              <Input
                type="number"
                min={15}
                step={15}
                required
                value={bookingForm.duration}
                onChange={(event) =>
                  setBookingForm({ ...bookingForm, duration: Number(event.target.value) })
                }
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Дата">
              <Input
                type="date"
                required
                value={bookingForm.date}
                onChange={(event) =>
                  setBookingForm({ ...bookingForm, date: event.target.value })
                }
              />
            </Field>
            <Field label="Время">
              <Input
                type="time"
                required
                value={bookingForm.time}
                onChange={(event) =>
                  setBookingForm({ ...bookingForm, time: event.target.value })
                }
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Стоимость, ₽">
              <Input
                type="number"
                min={0}
                required
                value={bookingForm.price}
                onChange={(event) =>
                  setBookingForm({ ...bookingForm, price: Number(event.target.value) })
                }
              />
            </Field>
            <Field label="Депозит, ₽" hint="0 — без депозита">
              <Input
                type="number"
                min={0}
                required
                value={bookingForm.depositAmount}
                onChange={(event) =>
                  setBookingForm({ ...bookingForm, depositAmount: Number(event.target.value) })
                }
              />
            </Field>
          </div>

          {studioData && (
            <p className="rounded-xl border border-ink-700 bg-ink-900/60 px-3 py-2.5 text-xs text-ink-400">
              Студия «{studioData.studio.name}» работает с {studioData.studio.openAt} до{' '}
              {studioData.studio.closeAt}. Запись создаётся в студийном процессе — кресло не
              выбирается.
            </p>
          )}
        </form>
      </Modal>
    </div>
  );
};

/** Карточка показателя студии. */
const StudioStatCard = ({
  label,
  value,
  icon,
  tone = 'accent',
}: {
  label: string;
  value: string;
  icon: ReactNode;
  tone?: 'accent' | 'success';
}) => {
  const tones = {
    accent: 'text-accent-300 bg-accent-500/10 ring-accent-500/20',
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