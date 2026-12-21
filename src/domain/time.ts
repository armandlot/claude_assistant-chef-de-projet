import type { DateStr, Minutes, Weekday } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

/** `"09:30"` -> 570. Throws on malformed input. */
export function parseHHMM(value: string): Minutes {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) throw new Error(`Invalid time: ${value}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) throw new Error(`Invalid time: ${value}`);
  return h * 60 + min;
}

/** 570 -> `"09:30"`. */
export function formatHHMM(minutes: Minutes): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export function toDateStr(date: Date): DateStr {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Local midnight of the given day. */
export function fromDateStr(day: DateStr): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function addDays(day: DateStr, n: number): DateStr {
  const d = fromDateStr(day);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

export function weekdayOf(day: DateStr): Weekday {
  return fromDateStr(day).getDay() as Weekday;
}

/** Local `Date` for a day plus minutes since midnight (DST-safe: uses setHours). */
export function atMinutes(day: DateStr, minutes: Minutes): Date {
  const d = fromDateStr(day);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d;
}

/** Minutes since local midnight of `day` for a `Date`, clamped to the day. */
export function minutesInDay(date: Date, day: DateStr): Minutes {
  const start = fromDateStr(day).getTime();
  const raw = Math.round((date.getTime() - start) / 60000);
  return Math.min(Math.max(raw, 0), 24 * 60);
}
