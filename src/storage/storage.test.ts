import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TASK_TYPES } from '../domain/defaults';
import type { Task } from '../domain/types';
import { openDb, type Db } from './db';
import { exportData, importData, ImportError, parseExport } from './exchange';
import { isDemoUrl, dbNameFor } from './mode';
import {
  deleteTask,
  listTaskTypes,
  listTasks,
  loadSettings,
  putTask,
  saveSettings,
  saveTaskTypes,
  wipe,
} from './repo';

let db: Db;
let n = 0;

beforeEach(async () => {
  n += 1;
  db = await openDb(`test-${n}`);
});

const task = (id: string, p: Partial<Task> = {}): Task => ({
  id,
  title: `Task ${id}`,
  typeId: 'standard',
  dueDate: '2026-12-22',
  important: true,
  urgent: false,
  done: false,
  createdAt: 1,
  ...p,
});

describe('repo', () => {
  it('stores, updates and deletes tasks', async () => {
    await putTask(db, task('a'));
    await putTask(db, task('b'));
    await putTask(db, task('a', { title: 'Renamed' }));
    await deleteTask(db, 'b');
    expect(await listTasks(db)).toEqual([task('a', { title: 'Renamed' })]);
  });

  it('seeds default task types once, then keeps the user order', async () => {
    expect(await listTaskTypes(db)).toEqual(DEFAULT_TASK_TYPES);
    const custom = [
      { id: 'x', name: 'Workshop', durationMin: 180 },
      { id: 'quick-win', name: 'Quick win', durationMin: 30 },
    ];
    await saveTaskTypes(db, custom);
    expect(await listTaskTypes(db)).toEqual(custom);
    await saveTaskTypes(db, []);
    expect(await listTaskTypes(db)).toEqual([]);
  });

  it('converts older task types to half-hour slots once', async () => {
    await saveTaskTypes(db, [
      { id: 'quick-win', name: 'Quick win', durationMin: 15 },
      { id: 'standard', name: 'Standard task', durationMin: 45 },
      { id: 'time-consuming', name: 'Time-consuming', durationMin: 120 },
    ]);
    expect((await listTaskTypes(db)).map((t) => t.durationMin)).toEqual([30, 60, 180]);
    // A later choice of 120 min is the user's own and stays.
    await saveTaskTypes(db, [{ id: 'time-consuming', name: 'T', durationMin: 120 }]);
    expect((await listTaskTypes(db))[0]?.durationMin).toBe(120);
  });

  it('merges stored settings over defaults', async () => {
    const s = await loadSettings(db);
    expect(s.bufferAfterMeetingMin).toBe(10);
    await saveSettings(db, { ...s, bufferAfterMeetingMin: 5 });
    expect((await loadSettings(db)).bufferAfterMeetingMin).toBe(5);
  });

  it('wipes everything', async () => {
    await putTask(db, task('a'));
    const s = await loadSettings(db);
    await saveSettings(db, { ...s, language: 'fr' });
    await wipe(db);
    expect(await listTasks(db)).toEqual([]);
    expect((await loadSettings(db)).language).toBe('en');
  });
});

describe('export / import', () => {
  it('round-trips data and never exports the AI key', async () => {
    await putTask(db, task('a'));
    const s = await loadSettings(db);
    await saveSettings(db, {
      ...s,
      legend: [{ code: 'P1', meaning: 'Padel' }],
      ai: { provider: 'openai', apiKey: 'sk-secret' },
      calendarLink: { key: 'link-secret', url: 'https://script.google.com/macros/s/x/exec' },
    });

    const file = await exportData(db, new Date('2026-12-21T08:00:00Z'));
    const text = JSON.stringify(file);
    expect(text).not.toContain('sk-secret');
    expect(text).not.toContain('link-secret');
    expect(text).not.toContain('script.google.com');
    expect(file.settings.ai).toEqual({ provider: 'openai', model: undefined });

    const other = await openDb(`other-${n}`);
    await importData(other, parseExport(text));
    expect(await listTasks(other)).toEqual([task('a')]);
    const imported = await loadSettings(other);
    expect(imported.legend).toEqual([{ code: 'P1', meaning: 'Padel' }]);
    expect(imported.ai).toBeUndefined();
    expect(imported.calendarLink).toBeUndefined();
  });

  it('keeps the existing local key when importing', async () => {
    const s = await loadSettings(db);
    await saveSettings(db, {
      ...s,
      ai: { provider: 'anthropic', apiKey: 'local-key' },
      calendarLink: { key: 'k', url: 'u' },
    });
    const file = await exportData(db);
    await importData(db, file);
    expect((await loadSettings(db)).ai?.apiKey).toBe('local-key');
    expect((await loadSettings(db)).calendarLink).toEqual({ key: 'k', url: 'u' });
  });

  it('converts a version 1 file on import and keeps version 2 as is', async () => {
    const file = await exportData(db);
    const types = [{ id: 'time-consuming', name: 'T', durationMin: 120 }];
    await importData(db, { ...file, version: 1, taskTypes: types });
    expect((await listTaskTypes(db))[0]?.durationMin).toBe(180);
    await importData(db, { ...file, taskTypes: types });
    expect((await listTaskTypes(db))[0]?.durationMin).toBe(120);
  });

  it('rejects invalid files with a reason', () => {
    const reason = (text: string) => {
      try {
        parseExport(text);
        return 'ok';
      } catch (e) {
        return e instanceof ImportError ? e.message : 'other';
      }
    };
    expect(reason('nope')).toBe('not-json');
    expect(reason('{}')).toBe('wrong-format');
    const good = { format: 'po-pocket-export', version: 1, tasks: [], taskTypes: [], settings: {} };
    expect(reason(JSON.stringify(good))).toBe('ok');
    expect(reason(JSON.stringify({ ...good, version: 99 }))).toBe('newer-version');
    expect(reason(JSON.stringify({ ...good, tasks: [{ id: 1 }] }))).toBe('bad-tasks');
    expect(
      reason(JSON.stringify({ ...good, taskTypes: [{ id: 'a', name: 'A', durationMin: 0 }] })),
    ).toBe('bad-types');
  });
});

describe('mode', () => {
  it('detects the demo URL', () => {
    expect(isDemoUrl('?demo=1')).toBe(true);
    expect(isDemoUrl('?demo')).toBe(true);
    expect(isDemoUrl('?demo=0')).toBe(false);
    expect(isDemoUrl('')).toBe(false);
    expect(dbNameFor(true)).not.toBe(dbNameFor(false));
  });
});
