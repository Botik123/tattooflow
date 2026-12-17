import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/axios';
import { getErrorMessage } from '../lib/apiError';
import { DEPOSIT_STATUS_LABELS } from '../lib/bookingStatus';
import {
  cleanClientName,
  formatDate,
  formatDateTime,
  formatMoney,
} from '../lib/format';
import type { ClientCard, ClientSummary } from '../types';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Field';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { Spinner } from '../components/ui/Spinner';
import { StatusBadge } from '../components/ui/Badge';
import { SearchIcon, UsersIcon } from '../components/ui/icons';

const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

/**
 * База клиентов мастера с поиском и историей сеансов (ТЗ, F-06 / F-08).
 */
export const Clients = () => {
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<ClientCard | null>(null);
  const [cardLoading, setCardLoading] = useState(false);

  const fetchClients = useCallback(async (search: string) => {
    try {
      setLoading(true);
      setError('');
      const response = await api.get<ClientSummary[]>('/clients', {
        params: search ? { q: search } : {},
      });
      setClients(response.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Не удалось загрузить клиентов'));
    } finally {
      setLoading(false);
    }
  }, []);

  // Дебаунс поиска, чтобы не дёргать API на каждый символ
  useEffect(() => {
    const timer = setTimeout(() => fetchClients(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query, fetchClients]);

  const openCard = async (clientId: string) => {
    try {
      setCardLoading(true);
      const response = await api.get<ClientCard>(`/clients/${clientId}`);
      setSelected(response.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Не удалось загрузить карточку клиента'));
    } finally {
      setCardLoading(false);
    }
  };

  const selectedName = selected ? cleanClientName(selected.notes) : '';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Клиенты"
        description="База клиентов, история сеансов и заметки мастера."
      />

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
          <button
            type="button"
            onClick={() => setError('')}
            className="text-xs text-rose-300 hover:text-rose-100"
          >
            Скрыть
          </button>
        </div>
      )}

      <div className="relative max-w-md">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Поиск по телефону или заметкам…"
          className="pl-9"
          aria-label="Поиск клиентов"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-400">
          <Spinner className="size-4" />
          Загрузка клиентов…
        </div>
      ) : clients.length === 0 ? (
        <EmptyState
          icon={<UsersIcon className="size-5" />}
          title={query ? 'Ничего не найдено' : 'Клиентов пока нет'}
          description={
            query
              ? 'Попробуйте изменить запрос.'
              : 'Клиенты появляются здесь после первой созданной записи.'
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {clients.map((client) => {
            const name = cleanClientName(client.notes);

            return (
              <button
                key={client.id}
                type="button"
                onClick={() => openCard(client.id)}
                className="group rounded-2xl border border-ink-700/80 bg-ink-850/70 p-5 text-left transition-colors hover:border-accent-500/50 hover:bg-ink-800/70"
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-500/15 text-sm font-semibold text-accent-200 ring-1 ring-inset ring-accent-500/25">
                    {initials(name) || '?'}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink-100">{name}</p>
                    <p className="truncate text-xs text-ink-400">
                      {client.phone || 'Телефон не указан'}
                    </p>
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-ink-700/60 pt-3 text-xs">
                  <div>
                    <dt className="text-ink-400">Сеансов</dt>
                    <dd className="mt-0.5 font-medium text-ink-200">{client.sessionsCount}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-400">Сумма</dt>
                    <dd className="mt-0.5 font-medium text-ink-200">
                      {formatMoney(client.totalSpent)}
                    </dd>
                  </div>
                </dl>

                <p className="mt-3 text-xs text-ink-500">
                  {client.lastVisitAt
                    ? `Последний визит: ${formatDate(client.lastVisitAt)}`
                    : 'Визитов ещё не было'}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {cardLoading && (
        <div className="fixed bottom-6 right-6 flex items-center gap-2 rounded-xl border border-ink-700 bg-ink-850 px-4 py-3 text-sm text-ink-300 shadow-xl">
          <Spinner className="size-4" />
          Загрузка карточки…
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selectedName}
        description={selected?.phone || 'Телефон не указан'}
        size="lg"
        footer={
          <span className="text-xs text-ink-400">
            Всего сеансов: {selected?.sessions.length ?? 0}
          </span>
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              {selected.social && (
                <span className="rounded-lg bg-ink-800 px-2.5 py-1 text-xs text-ink-300">
                  {selected.social}
                </span>
              )}
              <span className="rounded-lg bg-ink-800 px-2.5 py-1 text-xs text-ink-300">
                Потрачено: {formatMoney(selected.totalSpent)}
              </span>
            </div>

            {selected.notes && !selected.notes.startsWith('Создан автоматически:') && (
              <div>
                <h4 className="text-xs font-medium uppercase tracking-wide text-ink-400">
                  Заметки
                </h4>
                <p className="mt-1.5 rounded-xl bg-ink-800/60 px-3 py-2 text-sm text-ink-200">
                  {selected.notes}
                </p>
              </div>
            )}

            <div>
              <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-400">
                История сеансов
              </h4>

              {selected.sessions.length === 0 ? (
                <p className="text-sm text-ink-400">Сеансов пока нет.</p>
              ) : (
                <ul className="space-y-2">
                  {selected.sessions.map((session) => (
                    <li
                      key={session.id}
                      className="rounded-xl border border-ink-700/70 bg-ink-900/40 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-ink-100">{session.serviceName}</span>
                        <span className="text-sm text-ink-300">{formatMoney(session.price)}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-400">
                        <StatusBadge status={session.status} />
                        <span>{formatDateTime(session.startAt)}</span>
                        <span>
                          ·{' '}
                          {session.place === 'STUDIO'
                            ? 'Студия'
                            : session.seatName || 'Коворкинг'}
                        </span>
                      </div>
                      {session.depositAmount > 0 && (
                        <p className="mt-1.5 text-xs text-ink-500">
                          Депозит: {formatMoney(session.depositAmount)} ·{' '}
                          {DEPOSIT_STATUS_LABELS[session.depositStatus] ?? session.depositStatus}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};