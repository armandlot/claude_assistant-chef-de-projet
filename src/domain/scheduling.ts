import type { CalendarEvent, DateStr, Interval, Minutes, ProtectedRange } from './types';
import { ceilToStep, floorToStep, SLOT_STEP } from './rhythm';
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

/** True if `slot` fits entirely inside one of the free intervals. */
export function fitsInFree(slot: Interval, free: readonly Interval[]): boolean {
  return free.some((f) => slot.start >= f.start && slot.end <= f.end);
}

/** Free time that slots can really use: gaps trimmed to the half-hour grid, too short ones dropped. */
export function usableFree(free: readonly Interval[]): Interval[] {
  return free
    .map((f) => ({ start: ceilToStep(f.start), end: floorToStep(f.end) }))
    .filter((f) => f.end - f.start >= SLOT_STEP);
}

/**
 * Start options for a slot of `durationMin`: the first half-hour starts of each gap, capped per gap.
 * The user picks; nothing is placed automatically.
 */
export function slotOptions(
  free: readonly Interval[],
  durationMin: number,
  maxPerGap = 3,
): Interval[] {
  return usableFree(free).flatMap((gap) => {
    const out: Interval[] = [];
    for (let s = gap.start; s + durationMin <= gap.end && out.length < maxPerGap; s += SLOT_STEP)
      out.push({ start: s, end: s + durationMin });
    return out;
  });
}

/**
 * The option to recommend. Law of Carlson: broken-up work takes longer, so prefer the slot that
 * leaves the fewest leftover pieces, then the tightest gap. Law of Fraisse: a dreaded task feels
 * longer the more it waits, so it simply goes as early as possible.
 */
export function bestSlot(
  free: readonly Interval[],
  options: readonly Interval[],
  dreaded = false,
): Interval | undefined {
  const gaps = usableFree(free);
  const cost = (o: Interval) => {
    const gap = gaps.find((g) => o.start >= g.start && o.end <= g.end);
    if (!gap) return Infinity;
    const before = o.start - gap.start;
    const after = gap.end - o.end;
    return ((before > 0 ? 1 : 0) + (after > 0 ? 1 : 0)) * 10_000 + before + after;
  };
  return [...options].sort((a, b) => (dreaded ? 0 : cost(a) - cost(b)) || a.start - b.start)[0];
}
