/** Форматирование дат, времени и денег в одном месте. */

const pad = (value: number) => String(value).padStart(2, '0');

/** Дата в формате 31.12.2026. */
export const formatDate = (value: string | Date): string =>
  new Date(value).toLocaleDateString('ru-RU');

/** Время в формате 14:30. */
export const formatTime = (value: string | Date): string =>
  new Date(value).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

/** Дата и время: 31.12.2026, 14:30. */
export const formatDateTime = (value: string | Date): string =>
  new Date(value).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/** Сумма в рублях: 5 000 ₽. */
export const formatMoney = (value: number): string =>
  `${value.toLocaleString('ru-RU')} ₽`;

/** Значение для <input type="date"> по локальной дате. */
export const toDateInputValue = (value: Date): string =>
  `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;

/** Значение для <input type="time"> по локальному времени. */
export const toTimeInputValue = (value: Date): string =>
  `${pad(value.getHours())}:${pad(value.getMinutes())}`;

/** Сегодняшняя дата в формате YYYY-MM-DD. */
export const todayISO = (): string => toDateInputValue(new Date());

/**
 * Имя клиента хранится в заметках с техническим префиксом
 * (запись создаётся автоматически) — убираем его для отображения.
 */
export const cleanClientName = (value: string | null | undefined): string =>
  (value ?? '').replace('Создан автоматически:', '').trim() || 'Без имени';