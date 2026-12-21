import { describe, expect, it } from 'vitest';
import {
  addDays,
  atMinutes,
  formatHHMM,
  minutesInDay,
  parseHHMM,
  toDateStr,
  weekdayOf,
} from './time';

describe('time helpers', () => {
  it('parses and formats HH:MM', () => {
    expect(parseHHMM('09:30')).toBe(570);
    expect(parseHHMM('0:05')).toBe(5);
    expect(parseHHMM('24:00')).toBe(1440);
    expect(formatHHMM(570)).toBe('09:30');
    expect(() => parseHHMM('25:00')).toThrow();
    expect(() => parseHHMM('9h30')).toThrow();
  });

  it('handles dates in local time', () => {
    expect(toDateStr(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(weekdayOf('2026-12-21')).toBe(1); // a Monday
  });

  it('round-trips minutes within a day', () => {
    const d = atMinutes('2026-12-21', 615);
    expect(d.getHours()).toBe(10);
    expect(d.getMinutes()).toBe(15);
    expect(minutesInDay(d, '2026-12-21')).toBe(615);
    expect(minutesInDay(new Date(2026, 11, 20, 23), '2026-12-21')).toBe(0);
    expect(minutesInDay(new Date(2026, 11, 22, 1), '2026-12-21')).toBe(1440);
  });
});
