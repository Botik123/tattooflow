/**
 * Расчёт свободных временных слотов кресла (ТЗ, F-04 / F-12 / 6.2).
 * Чистые функции без обращений к БД — их удобно покрыть юнит-тестами.
 */

export interface Interval {
  start: Date;
  end: Date;
}

/** Пересекаются ли два интервала (полуинтервалы [start, end)). */
export const intervalsOverlap = (a: Interval, b: Interval): boolean =>
  a.start < b.end && b.start < a.end;

/** Есть ли хотя бы одно пересечение интервала с набором занятых. */
export const hasConflict = (candidate: Interval, busy: Interval[]): boolean =>
  busy.some((item) => intervalsOverlap(candidate, item));

/**
 * Записи и брони в БД хранят границы как startAt/endAt —
 * приводим их к виду Interval для проверки пересечений.
 */
export const asInterval = <T extends { startAt: Date; endAt: Date }>(item: T): Interval => ({
  start: item.startAt,
  end: item.endAt,
});

/**
 * Возвращает начала свободных слотов внутри окна [dayStart, dayEnd).
 * Слот длиной stepMinutes считается свободным, если он не пересекается
 * ни с одной занятой записью / бронью кресла.
 */
export const getFreeSlots = (
  dayStart: Date,
  dayEnd: Date,
  busy: Interval[],
  stepMinutes = 60,
): Date[] => {
  const stepMs = stepMinutes * 60 * 1000;
  const free: Date[] = [];

  // Неинформативно: слот не влезает в окно или окно пустое
  if (stepMs <= 0 || dayEnd.getTime() <= dayStart.getTime()) return free;

  for (let cursor = dayStart.getTime(); cursor + stepMs <= dayEnd.getTime(); cursor += stepMs) {
    const slot: Interval = { start: new Date(cursor), end: new Date(cursor + stepMs) };
    if (!hasConflict(slot, busy)) free.push(slot.start);
  }

  return free;
};

/**
 * Разбивает день на слоты с пометкой занятости — удобно для сетки
 * «кресла × время» (ТЗ, 4.2).
 */
export const getSlotGrid = (
  dayStart: Date,
  dayEnd: Date,
  busy: Interval[],
  stepMinutes = 60,
): Array<{ start: Date; end: Date; busy: boolean }> => {
  const stepMs = stepMinutes * 60 * 1000;
  const grid: Array<{ start: Date; end: Date; busy: boolean }> = [];

  if (stepMs <= 0 || dayEnd.getTime() <= dayStart.getTime()) return grid;

  for (let cursor = dayStart.getTime(); cursor + stepMs <= dayEnd.getTime(); cursor += stepMs) {
    const slot: Interval = { start: new Date(cursor), end: new Date(cursor + stepMs) };
    grid.push({ start: slot.start, end: slot.end, busy: hasConflict(slot, busy) });
  }

  return grid;
};

/** Окно работы коворкинга по умолчанию: 09:00–22:00 локального дня. */
export const dayWindow = (date: Date): { start: Date; end: Date } => {
  const start = new Date(date);
  start.setHours(9, 0, 0, 0);

  const end = new Date(date);
  end.setHours(22, 0, 0, 0);

  return { start, end };
};