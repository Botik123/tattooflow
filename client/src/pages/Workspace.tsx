import { useEffect, useState } from 'react';
import { api } from '../api/axios';
import { getErrorMessage } from '../lib/apiError';
import { cx } from '../lib/cx';
import { formatTime, todayISO } from '../lib/format';
import type { WorkspaceDay } from '../types';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Field';
import { PageHeader } from '../components/ui/PageHeader';
import { Spinner } from '../components/ui/Spinner';
import { SeatIcon } from '../components/ui/icons';

/**
 * Расписание коворкинга — сетка «кресла × время» (ТЗ, п. 4.2 / F-12 / F-14).
 */
export const Workspace = () => {
  const [date, setDate] = useState(todayISO);
  const [data, setData] = useState<WorkspaceDay | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        setLoading(true);
        setError('');
        const response = await api.get<WorkspaceDay>('/workspaces/day', { params: { date } });
        if (!cancelled) setData(response.data);
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err, 'Не удалось загрузить расписание'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [date]);

  const totalSlots = data?.seats.reduce((sum, seat) => sum + seat.slots.length, 0) ?? 0;
  const busySlots = data?.seats.reduce(
    (sum, seat) => sum + seat.slots.filter((slot) => slot.busy).length,
    0,
  ) ?? 0;
  const loadPercent = totalSlots > 0 ? Math.round((busySlots / totalSlots) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Коворкинг"
        description="Загрузка кресел по времени — свободно или занято."
        actions={
          <Input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            aria-label="Дата расписания"
            className="w-auto"
          />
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

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-400">
          <Spinner className="size-4" />
          Загрузка расписания…
        </div>
      ) : !data || data.seats.length === 0 ? (
        <EmptyState
          icon={<SeatIcon className="size-5" />}
          title="Кресла не найдены"
          description="Откройте раздел «Расписание» — коворкинг создастся автоматически."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-ink-300">
            <span>
              Кресел: <span className="font-medium text-ink-100">{data.seats.length}</span>
            </span>
            <span>
              Занято слотов:{' '}
              <span className="font-medium text-ink-100">
                {busySlots} из {totalSlots}
              </span>
            </span>
            <span className="flex items-center gap-2">
              <span className="h-1.5 w-28 overflow-hidden rounded-full bg-ink-700">
                <span
                  className="block h-full rounded-full bg-accent-500"
                  style={{ width: `${loadPercent}%` }}
                />
              </span>
              {loadPercent}%
            </span>
          </div>

          <Card className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="sticky left-0 z-10 min-w-40 border-b border-r border-ink-700 bg-ink-850 px-4 py-3 text-left font-medium text-ink-400">
                      Кресло
                    </th>
                    {data.grid.map((slot) => (
                      <th
                        key={slot.start}
                        className="min-w-16 border-b border-ink-700 px-2 py-3 text-center font-medium text-ink-400"
                      >
                        {formatTime(slot.start)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.seats.map((seat) => (
                    <tr key={seat.seatId}>
                      <td className="sticky left-0 z-10 border-b border-r border-ink-700 bg-ink-850 px-4 py-2.5">
                        <p className="font-medium text-ink-100">{seat.seatName}</p>
                        <p className="text-xs text-ink-400">{seat.workspaceName}</p>
                      </td>
                      {seat.slots.map((slot) => (
                        <td
                          key={`${seat.seatId}-${slot.start}`}
                          className="border-b border-ink-800 p-1"
                        >
                          <div
                            title={slot.busy ? 'Занято' : 'Свободно'}
                            className={cx(
                              'h-8 rounded-md transition-colors',
                              slot.busy
                                ? 'bg-rose-500/35 ring-1 ring-inset ring-rose-400/30'
                                : 'bg-emerald-500/10 hover:bg-emerald-500/20',
                            )}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="flex flex-wrap gap-5 text-xs text-ink-400">
            <span className="flex items-center gap-2">
              <span className="inline-block size-3.5 rounded bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/20" />
              Свободно
            </span>
            <span className="flex items-center gap-2">
              <span className="inline-block size-3.5 rounded bg-rose-500/35 ring-1 ring-inset ring-rose-400/30" />
              Занято
            </span>
          </div>
        </>
      )}
    </div>
  );
};