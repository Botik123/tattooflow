import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api/axios';
import { getErrorMessage } from '../lib/apiError';
import { cx } from '../lib/cx';
import { formatTime, todayISO } from '../lib/format';
import type { AdminSeat, AdminWorkspaceDay, MastersScheduleResponse } from '../types';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Input, LabeledInput } from '../components/ui/Field';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { Spinner } from '../components/ui/Spinner';
import { PlusIcon, SeatIcon, TrashIcon } from '../components/ui/icons';

type Tab = 'seats' | 'grid' | 'masters';

const TABS: Array<{ value: Tab; label: string }> = [
  { value: 'seats', label: 'Кресла' },
  { value: 'grid', label: 'Загрузка по дням' },
  { value: 'masters', label: 'График мастеров' },
];

const hoursLabel = (hours: number) => `${hours.toFixed(1).replace('.', ',')} ч`;

/**
 * Коворкинг администратора: свои кресла, их загрузка и график мастеров.
 * ТЗ, F-12 / F-14 / F-15.
 */
export const AdminWorkspace = () => {
  const [tab, setTab] = useState<Tab>('seats');
  const [date, setDate] = useState(todayISO);

  const [seats, setSeats] = useState<AdminSeat[]>([]);
  const [workspaceName, setWorkspaceName] = useState('');
  const [day, setDay] = useState<AdminWorkspaceDay | null>(null);
  const [schedule, setSchedule] = useState<MastersScheduleResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [newSeatName, setNewSeatName] = useState('');
  const [saving, setSaving] = useState(false);

  const loadSeats = useCallback(async () => {
    const response = await api.get<{ workspace: { name: string }; seats: AdminSeat[] }>(
      '/admin/seats',
      { params: { date } },
    );
    setSeats(response.data.seats);
    setWorkspaceName(response.data.workspace.name);
  }, [date]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        setLoading(true);
        setError('');

        if (tab === 'seats') {
          await loadSeats();
        } else if (tab === 'grid') {
          const response = await api.get<AdminWorkspaceDay>('/admin/day', {
            params: { date },
          });
          if (!cancelled) setDay(response.data);
        } else {
          const response = await api.get<MastersScheduleResponse>('/admin/masters-schedule', {
            params: { date },
          });
          if (!cancelled) setSchedule(response.data);
        }
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err, 'Не удалось загрузить данные'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [tab, date, loadSeats]);

  const totalBusyHours = useMemo(
    () => seats.reduce((sum, seat) => sum + seat.busyHours, 0),
    [seats],
  );

  const handleAddSeat = async () => {
    try {
      setSaving(true);
      setError('');
      await api.post('/admin/seats', { name: newSeatName });
      setAddOpen(false);
      setNewSeatName('');
      setNotice('Кресло добавлено');
      await loadSeats();
    } catch (err) {
      setError(getErrorMessage(err, 'Не удалось добавить кресло'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSeat = async (seat: AdminSeat) => {
    try {
      setError('');
      setNotice('');
      await api.delete(`/admin/seats/${seat.id}`);
      setNotice(`Кресло «${seat.name}» удалено`);
      await loadSeats();
    } catch (err) {
      setNotice('');
      setError(getErrorMessage(err, 'Не удалось удалить кресло'));
    }
  };

  const handleCancelReservation = async (reservationId: string) => {
    try {
      setError('');
      await api.delete(`/admin/reservations/${reservationId}`);
      setNotice('Бронь отменена, мастер уведомлён');

      const response = await api.get<AdminWorkspaceDay>('/admin/day', { params: { date } });
      setDay(response.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Не удалось отменить бронь'));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Коворкинг"
        description={
          workspaceName ? `${workspaceName}: кресла, загрузка и график мастеров.` : undefined
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={date}
              min={todayISO()}
              onChange={(event) => setDate(event.target.value)}
              aria-label="Дата"
              className="w-auto"
            />
            {tab === 'seats' && (
              <Button icon={<PlusIcon className="size-4" />} onClick={() => setAddOpen(true)}>
                Кресло
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap gap-1 rounded-xl border border-ink-700 bg-ink-900/60 p-1">
        {TABS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={cx(
              'flex-1 rounded-lg px-3 py-2 text-sm transition-colors',
              tab === value
                ? 'bg-ink-800 font-medium text-ink-100 ring-1 ring-inset ring-ink-600'
                : 'text-ink-400 hover:text-ink-200',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-400">
          <Spinner className="size-4" />
          Загрузка…
        </div>
      ) : tab === 'seats' ? (
        seats.length === 0 ? (
          <EmptyState
            icon={<SeatIcon className="size-5" />}
            title="Кресел пока нет"
            description="Добавьте первое кресло, чтобы мастера могли его бронировать."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="flex items-center gap-4">
              <SeatIcon className="size-8 text-accent-300" />
              <div>
                <p className="text-2xl font-semibold">{seats.length}</p>
                <p className="text-xs text-ink-400">кресел в коворкинге</p>
              </div>
            </Card>
            <Card className="flex items-center gap-4">
              <div>
                <p className="text-2xl font-semibold">{hoursLabel(totalBusyHours)}</p>
                <p className="text-xs text-ink-400">занятого времени на {formatDateLabel(date)}</p>
              </div>
            </Card>

            {seats.map((seat) => (
              <Card key={seat.id} className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink-100">{seat.name}</p>
                    <p className="mt-0.5 text-xs text-ink-400">
                      {seat.bookingsCount} сеансов · {seat.reservationsCount} броней
                    </p>
                  </div>
                  <Badge className="bg-accent-500/10 text-accent-200 ring-1 ring-inset ring-accent-500/20">
                    {hoursLabel(seat.busyHours)}
                  </Badge>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  icon={<TrashIcon className="size-4" />}
                  onClick={() => handleDeleteSeat(seat)}
                  className="text-ink-400 hover:bg-rose-500/10 hover:text-rose-300"
                >
                  Удалить
                </Button>
              </Card>
            ))}
          </div>
        )
      ) : tab === 'grid' ? (
        !day || day.seats.length === 0 ? (
          <EmptyState
            icon={<SeatIcon className="size-5" />}
            title="Нет данных"
            description="Добавьте кресла, чтобы видеть их загрузку."
          />
        ) : (
          <div className="space-y-4">
            {day.seats.map((seat) => (
              <Card key={seat.seatId} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-ink-100">{seat.seatName}</p>
                  {seat.reservations.length > 0 && (
                    <span className="text-xs text-ink-400">
                      броней: {seat.reservations.length}
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <div className="flex gap-1">
                    {seat.slots.map((slot) => (
                      <div
                        key={slot.start}
                        title={
                          slot.busy
                            ? `${slot.label} — ${slot.masterEmail}`
                            : `${formatTime(slot.start)} свободно`
                        }
                        className={cx(
                          'flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-lg text-[10px] transition-colors',
                          slot.busy
                            ? slot.kind === 'reservation'
                              ? 'bg-amber-500/25 text-amber-100 ring-1 ring-inset ring-amber-400/30'
                              : 'bg-rose-500/30 text-rose-100 ring-1 ring-inset ring-rose-400/30'
                            : 'bg-emerald-500/10 text-ink-400',
                        )}
                      >
                        <span className="font-medium">{formatTime(slot.start)}</span>
                        {slot.busy && <span className="mt-0.5">{slot.kind === 'booking' ? 'сеанс' : 'бронь'}</span>}
                      </div>
                    ))}
                  </div>
                </div>

                {seat.reservations.length > 0 && (
                  <ul className="space-y-1.5 border-t border-ink-700/60 pt-3">
                    {seat.reservations.map((reservation) => (
                      <li
                        key={reservation.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-ink-300">
                          {reservation.masterEmail} · {formatTime(reservation.startAt)}–
                          {formatTime(reservation.endAt)}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleCancelReservation(reservation.id)}
                          className="text-rose-300 hover:bg-rose-500/10"
                        >
                          Снять бронь
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            ))}
          </div>
        )
      ) : !schedule || schedule.masters.length === 0 ? (
        <EmptyState
          icon={<SeatIcon className="size-5" />}
          title="Мастеров в этот день нет"
          description="Выберите другую дату — здесь видно, кто и сколько часов работает."
        />
      ) : (
        <div className="space-y-4">
          {schedule.masters.map((master) => (
            <Card key={master.masterEmail} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-ink-100">{master.masterEmail}</p>
                <Badge className="bg-accent-500/10 text-accent-200 ring-1 ring-inset ring-accent-500/20">
                  {hoursLabel(master.hours)}
                </Badge>
              </div>

              <ul className="space-y-1.5">
                {master.items.map((item, index) => (
                  <li
                    key={`${item.startAt}-${index}`}
                    className="flex flex-wrap items-center gap-2 text-xs text-ink-300"
                  >
                    <Badge
                      className={cx(
                        item.kind === 'booking'
                          ? 'bg-rose-400/10 text-rose-300 ring-1 ring-inset ring-rose-400/20'
                          : 'bg-amber-400/10 text-amber-300 ring-1 ring-inset ring-amber-400/20',
                      )}
                    >
                      {item.kind === 'booking' ? 'сеанс' : 'бронь'}
                    </Badge>
                    {item.seatName ?? 'без кресла'} · {formatTime(item.startAt)}–
                    {formatTime(item.endAt)}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Новое кресло"
        description="Кресло появится в расписании коворкинга"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAddOpen(false)}>
              Отмена
            </Button>
            <Button loading={saving} onClick={handleAddSeat}>
              Добавить
            </Button>
          </>
        }
      >
        <LabeledInput
          label="Название"
          placeholder="Кресло №4"
          value={newSeatName}
          onChange={(event) => setNewSeatName(event.target.value)}
        />
      </Modal>
    </div>
  );
};

/** Дата в коротком виде для подписей. */
const formatDateLabel = (value: string) =>
  new Date(`${value}T00:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });