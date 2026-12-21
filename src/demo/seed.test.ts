import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { DemoCalendar } from '../calendar/demo';
import { computeFreeSlots } from '../domain/scheduling';
import { sortedTasksForDay } from '../domain/sorting';
import { openDb } from '../storage/db';
import { listTasks, loadSettings } from '../storage/repo';
import { ensureDemoSeed, seedDemo } from './seed';

const DAY = '2026-12-21';

describe('demo seed', () => {
  it('creates a full day with tasks in every quadrant and protected lunch', async () => {
    const db = await openDb('demo-seed-1');
    await ensureDemoSeed(db, DAY);
    const tasks = sortedTasksForDay(await listTasks(db), DAY);
    expect(tasks.length).toBeGreaterThanOrEqual(6);
    expect(tasks[0]?.important && tasks[0]?.urgent).toBe(true);

    const cal = new DemoCalendar(db);
    await cal.connect();
    const settings = await loadSettings(db);
    const free = computeFreeSlots({
      events: await cal.listEvents(DAY),
      protectedRanges: settings.protectedRanges,
      day: DAY,
      bufferAfterMeetingMin: settings.bufferAfterMeetingMin,
      workStart: settings.workStart,
      workEnd: settings.workEnd,
    });
    expect(free.some((f) => f.start < 12 * 60 && f.end > 12 * 60)).toBe(false);
    expect(free.length).toBeGreaterThan(2);
  });

  it('keeps bookings until reset, and reset restores the fictional day', async () => {
    const db = await openDb('demo-seed-2');
    await ensureDemoSeed(db, DAY);
    const cal = new DemoCalendar(db);
    const before = (await cal.listEvents(DAY)).length;
    const id = await cal.createEvent(
      DAY,
      { start: 480, end: 525 },
      { summary: 'Focus: X', description: '' },
    );
    await ensureDemoSeed(db, DAY);
    expect((await cal.listEvents(DAY)).some((e) => e.id === id)).toBe(true);
    await seedDemo(db, DAY);
    expect(await cal.listEvents(DAY)).toHaveLength(before);
  });

  it('never puts a legend meaning in demo calendar events', async () => {
    const db = await openDb('demo-seed-3');
    await ensureDemoSeed(db, DAY);
    const titles = (await new DemoCalendar(db).listEvents(DAY)).map((e) => e.title).join(' ');
    expect(titles).toContain('Busy · P1');
    expect(titles).not.toContain('Padel');
  });
});
