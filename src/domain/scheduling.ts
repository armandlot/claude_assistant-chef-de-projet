import type { CalendarEvent, DateStr, Interval, Minutes, ProtectedRange } from './types';
import { weekdayOf } from './time';

export interface FreeSlotInput {
  events: readonly CalendarEvent[];
  protectedRanges: readonly ProtectedRange[];
  day: DateStr;
  bufferAfterMeetingMin: number;
  workStart: Minutes;
  workEnd: Minutes;
  /** Ignore time before this minute (e.g. "now" when planning today). */
  notBefore?: Minutes;
  /** Drop gaps shorter than this. */
  minDurationMin?: number;
}

/** Protected ranges that apply on the weekday of `day`. */
export function protectedRangesForDay(
  ranges: readonly ProtectedRange[],
  day: DateStr,
): ProtectedRange[] {
  const wd = weekdayOf(day);
  return ranges.filter((r) => r.weekdays.includes(wd) && r.end > r.start);
}

/** Sorts and merges overlapping or touching intervals. */
export function mergeIntervals(intervals: readonly Interval[]): Interval[] {
  const sorted = intervals
    .filter((i) => i.end > i.start)
    .map((i) => ({ ...i }))
    .sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const cur of sorted) {
    const last = out[out.length - 1];
    if (last && cur.start <= last.end) last.end = Math.max(last.end, cur.end);
    else out.push(cur);
  }
  return out;
}

/** `window` minus every `busy` interval. */
export function subtractIntervals(window: Interval, busy: readonly Interval[]): Interval[] {
  const free: Interval[] = [];
  let cursor = window.start;
  for (const b of mergeIntervals(busy)) {
    if (b.end <= cursor) continue;
    if (b.start >= window.end) break;
    if (b.start > cursor) free.push({ start: cursor, end: Math.min(b.start, window.end) });
    cursor = Math.max(cursor, b.end);
    if (cursor >= window.end) break;
  }
  if (cursor < window.end) free.push({ start: cursor, end: window.end });
  return free;
}

/**
 * Free time in the working window, honouring:
 * - meetings, each extended by the safety buffer (events booked by the app get no buffer),
 * - protected ranges recurring on that weekday,
 * - an optional "not before" cut (now).
 * All-day events are ignored: they rarely block time (holidays, reminders).
 */
export function computeFreeSlots(input: FreeSlotInput): Interval[] {
  const start = Math.max(input.workStart, input.notBefore ?? 0);
  const window: Interval = { start, end: input.workEnd };
  if (window.end <= window.start) return [];

  const busy: Interval[] = [];
  for (const e of input.events) {
    if (e.allDay) continue;
    const buffer = e.bookedByApp ? 0 : Math.max(0, input.bufferAfterMeetingMin);
    busy.push({ start: e.start, end: e.end + buffer });
  }
  for (const r of protectedRangesForDay(input.protectedRanges, input.day)) {
    busy.push({ start: r.start, end: r.end });
  }

  const min = input.minDurationMin ?? 1;
  return subtractIntervals(window, busy).filter((i) => i.end - i.start >= min);
}

/**
 * Candidate slots of exactly `durationMin` for a task: one per free gap that is long enough,
 * placed at the start of the gap. The user picks; nothing is placed automatically.
 */
export function candidateSlots(free: readonly Interval[], durationMin: number): Interval[] {
  return free
    .filter((f) => f.end - f.start >= durationMin)
    .map((f) => ({ start: f.start, end: f.start + durationMin }));
}

/** True if `slot` fits entirely inside one of the free intervals. */
export function fitsInFree(slot: Interval, free: readonly Interval[]): boolean {
  return free.some((f) => slot.start >= f.start && slot.end <= f.end);
}

/**
 * Start options for a task of `durationMin` inside free time: in each gap, the earliest start, then
 * starts aligned to `stepMin` (e.g. :00 and :30), at most `maxPerGap` per gap. The user picks one.
 */
export function slotOptions(
  free: readonly Interval[],
  durationMin: number,
  stepMin = 30,
  maxPerGap = 3,
): Interval[] {
  const out: Interval[] = [];
  for (const gap of free) {
    if (gap.end - gap.start < durationMin) continue;
    const starts = [gap.start];
    let next = Math.ceil((gap.start + 1) / stepMin) * stepMin;
    while (starts.length < maxPerGap && next + durationMin <= gap.end) {
      starts.push(next);
      next += stepMin;
    }
    for (const s of starts) out.push({ start: s, end: s + durationMin });
  }
  return out;
}
