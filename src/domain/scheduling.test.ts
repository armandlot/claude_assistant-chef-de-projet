import { describe, expect, it } from 'vitest';
import {
  candidateSlots,
  computeFreeSlots,
  fitsInFree,
  mergeIntervals,
  protectedRangesForDay,
  slotOptions,
  subtractIntervals,
  type FreeSlotInput,
} from './scheduling';
import type { CalendarEvent, ProtectedRange } from './types';
import { parseHHMM as h } from './time';

const MONDAY = '2026-12-21';
const SATURDAY = '2026-12-26';

const lunch: ProtectedRange = {
  id: 'lunch',
  label: 'Lunch',
  start: h('12:00'),
  end: h('14:00'),
  weekdays: [1, 2, 3, 4, 5],
};

const ev = (id: string, start: string, end: string, extra: Partial<CalendarEvent> = {}) => ({
  id,
  title: id,
  start: h(start),
  end: h(end),
  ...extra,
});

const base = (p: Partial<FreeSlotInput> = {}): FreeSlotInput => ({
  events: [],
  protectedRanges: [],
  day: MONDAY,
  bufferAfterMeetingMin: 0,
  workStart: h('08:00'),
  workEnd: h('19:00'),
  ...p,
});

const fmt = (xs: { start: number; end: number }[]) =>
  xs.map((x) => `${String(x.start / 60).padStart(2, '0')}-${x.end / 60}`);

describe('mergeIntervals', () => {
  it('merges overlapping and touching intervals and drops empty ones', () => {
    expect(
      mergeIntervals([
        { start: 600, end: 660 },
        { start: 540, end: 600 },
        { start: 650, end: 700 },
        { start: 800, end: 800 },
        { start: 900, end: 960 },
      ]),
    ).toEqual([
      { start: 540, end: 700 },
      { start: 900, end: 960 },
    ]);
  });
});

describe('subtractIntervals', () => {
  it('returns the window when nothing is busy', () => {
    expect(subtractIntervals({ start: 0, end: 100 }, [])).toEqual([{ start: 0, end: 100 }]);
  });

  it('clips busy intervals that cross the window edges', () => {
    expect(
      subtractIntervals({ start: 100, end: 200 }, [
        { start: 50, end: 120 },
        { start: 180, end: 300 },
      ]),
    ).toEqual([{ start: 120, end: 180 }]);
  });

  it('returns nothing when busy covers the window', () => {
    expect(subtractIntervals({ start: 100, end: 200 }, [{ start: 0, end: 500 }])).toEqual([]);
  });
});

describe('protectedRangesForDay', () => {
  it('applies weekday recurrence', () => {
    expect(protectedRangesForDay([lunch], MONDAY)).toHaveLength(1);
    expect(protectedRangesForDay([lunch], SATURDAY)).toHaveLength(0);
  });
});

describe('computeFreeSlots', () => {
  it('is the whole working window on an empty day', () => {
    expect(computeFreeSlots(base())).toEqual([{ start: h('08:00'), end: h('19:00') }]);
  });

  it('removes meetings and adds the safety buffer after each one', () => {
    const free = computeFreeSlots(
      base({
        events: [ev('standup', '09:00', '09:15'), ev('review', '10:00', '11:00')],
        bufferAfterMeetingMin: 10,
      }),
    );
    expect(free).toEqual([
      { start: h('08:00'), end: h('09:00') },
      { start: h('09:25'), end: h('10:00') },
      { start: h('11:10'), end: h('19:00') },
    ]);
  });

  it('does not add a buffer after slots the app booked itself', () => {
    const free = computeFreeSlots(
      base({
        events: [ev('focus', '09:00', '10:00', { bookedByApp: true })],
        bufferAfterMeetingMin: 10,
      }),
    );
    expect(free[1]).toEqual({ start: h('10:00'), end: h('19:00') });
  });

  it('honours protected ranges only on their weekdays', () => {
    expect(fmt(computeFreeSlots(base({ protectedRanges: [lunch] })))).toEqual(['08-12', '14-19']);
    expect(computeFreeSlots(base({ protectedRanges: [lunch], day: SATURDAY }))).toHaveLength(1);
  });

  it('merges a buffer that runs into a protected range', () => {
    const free = computeFreeSlots(
      base({
        events: [ev('sync', '11:00', '11:55')],
        bufferAfterMeetingMin: 10,
        protectedRanges: [lunch],
      }),
    );
    expect(free).toEqual([
      { start: h('08:00'), end: h('11:00') },
      { start: h('14:00'), end: h('19:00') },
    ]);
  });

  it('handles overlapping meetings and meetings outside working hours', () => {
    const free = computeFreeSlots(
      base({
        events: [
          ev('early', '07:00', '08:30'),
          ev('a', '09:00', '10:00'),
          ev('b', '09:30', '10:30'),
          ev('late', '18:30', '20:00'),
        ],
      }),
    );
    expect(free).toEqual([
      { start: h('08:30'), end: h('09:00') },
      { start: h('10:30'), end: h('18:30') },
    ]);
  });

  it('ignores all-day events', () => {
    const free = computeFreeSlots(
      base({ events: [ev('holiday', '00:00', '24:00', { allDay: true })] }),
    );
    expect(free).toHaveLength(1);
  });

  it('starts no earlier than "now" and drops gaps shorter than the minimum', () => {
    const free = computeFreeSlots(
      base({
        events: [ev('a', '10:00', '10:50'), ev('b', '11:00', '12:00')],
        notBefore: h('09:40'),
        minDurationMin: 15,
      }),
    );
    expect(free).toEqual([
      { start: h('09:40'), end: h('10:00') },
      { start: h('12:00'), end: h('19:00') },
    ]);
  });

  it('returns nothing when the day is over', () => {
    expect(computeFreeSlots(base({ notBefore: h('19:30') }))).toEqual([]);
  });
});

describe('candidateSlots', () => {
  const free = [
    { start: h('08:00'), end: h('08:30') },
    { start: h('09:25'), end: h('10:00') },
    { start: h('14:00'), end: h('19:00') },
  ];

  it('proposes one slot per gap that is long enough, at the start of the gap', () => {
    expect(candidateSlots(free, 30)).toEqual([
      { start: h('08:00'), end: h('08:30') },
      { start: h('09:25'), end: h('09:55') },
      { start: h('14:00'), end: h('14:30') },
    ]);
    expect(candidateSlots(free, 90)).toEqual([{ start: h('14:00'), end: h('15:30') }]);
  });

  it('checks that a slot fits inside free time', () => {
    expect(fitsInFree({ start: h('15:00'), end: h('16:00') }, free)).toBe(true);
    expect(fitsInFree({ start: h('09:30'), end: h('10:05') }, free)).toBe(false);
  });
});

describe('slotOptions', () => {
  it('offers the earliest start then aligned starts, capped per gap', () => {
    const free = [
      { start: h('09:25'), end: h('10:00') },
      { start: h('14:00'), end: h('19:00') },
    ];
    expect(slotOptions(free, 30).map((s) => s.start)).toEqual([
      h('09:25'),
      h('09:30'),
      h('14:00'),
      h('14:30'),
      h('15:00'),
    ]);
  });

  it('never proposes a slot that overflows its gap', () => {
    const free = [{ start: h('08:10'), end: h('09:20') }];
    const opts = slotOptions(free, 45);
    expect(opts.map((s) => s.start)).toEqual([h('08:10'), h('08:30')]);
    for (const o of opts) expect(fitsInFree(o, free)).toBe(true);
  });
});
