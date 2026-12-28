import { describe, expect, it } from 'vitest';
import { planSync, syncFields, type RemoteTask, type SyncLinks } from './taskSync';
import type { Task } from './types';

const DAY = '2026-12-28';
const task = (id: string, p: Partial<Task> = {}): Task => ({
  id,
  title: `Task ${id}`,
  typeId: 'standard',
  dueDate: DAY,
  important: true,
  urgent: false,
  done: false,
  createdAt: 100,
  ...p,
});
const remote = (id: string, p: Partial<RemoteTask> = {}): RemoteTask => ({
  id,
  title: 'Task a',
  notes: '',
  due: DAY,
  done: false,
  updated: 100,
  deleted: false,
  ...p,
});
const linked: SyncLinks = { a: { remoteId: 'r', base: syncFields(task('a')) } };
const nothing = { imports: [], patches: [], removals: [], push: [] };

describe('planSync, linked tasks', () => {
  it('does nothing when nothing changed', () => {
    expect(planSync([task('a')], [remote('r')], linked, DAY)).toEqual({
      ...nothing,
      links: linked,
    });
  });

  it('merges changes made to different fields on both sides', () => {
    const p = planSync([task('a', { title: 'New' })], [remote('r', { done: true })], linked, DAY);
    expect(p.patches).toEqual([{ taskId: 'a', fields: { done: true } }]);
    expect(p.push).toMatchObject([{ op: 'update', fields: { title: 'New', done: true } }]);
    // The push may fail: the base must still say what Google has agreed to.
    expect(p.links.a?.base.title).toBe('Task a');
  });

  it('lets the latest edit win when both changed the same field', () => {
    const local = task('a', { title: 'Here', updatedAt: 200 });
    const older = planSync([local], [remote('r', { title: 'There', updated: 150 })], linked, DAY);
    expect(older.patches).toEqual([]);
    expect(older.push).toMatchObject([{ fields: { title: 'Here' } }]);
    const newer = planSync([local], [remote('r', { title: 'There', updated: 250 })], linked, DAY);
    expect(newer.patches).toEqual([{ taskId: 'a', fields: { title: 'There' } }]);
    expect(newer.push).toEqual([]);
  });

  it('keeps the local date and title when Google has none', () => {
    const p = planSync([task('a')], [remote('r', { due: '', title: ' ' })], linked, DAY);
    expect(p).toMatchObject(nothing);
  });

  it('carries deletions both ways', () => {
    expect(planSync([], [remote('r')], linked, DAY).push).toEqual([
      { op: 'delete', taskId: 'a', remoteId: 'r' },
    ]);
    expect(planSync([task('a')], [remote('r', { deleted: true })], linked, DAY).removals).toEqual([
      'a',
    ]);
  });

  it('prefers an edit over a deletion, on either side', () => {
    const p = planSync([], [remote('r', { title: 'Changed' })], linked, DAY);
    expect(p.push).toEqual([]);
    expect(p.imports).toMatchObject([{ remoteId: 'r', fields: { title: 'Changed' } }]);
    const q = planSync(
      [task('a', { title: 'Changed' })],
      [remote('r', { deleted: true })],
      linked,
      DAY,
    );
    expect(q.removals).toEqual([]);
    expect(q.push).toMatchObject([{ op: 'create', taskId: 'a' }]);
  });

  it('never deletes local tasks just because the remote list is empty', () => {
    const p = planSync([task('a'), task('b', { done: true })], [], linked, DAY);
    expect(p.removals).toEqual([]);
    expect(p.push).toMatchObject([{ op: 'create', taskId: 'a' }]);
  });

  it('keeps finished tasks here when they are cleared in Google', () => {
    const p = planSync(
      [task('a', { done: true })],
      [remote('r', { deleted: true, done: true })],
      linked,
      DAY,
    );
    expect(p).toEqual({ ...nothing, links: {} });
  });

  it('does not loop on text longer than Google accepts, nor cut it here', () => {
    const long = task('a', { description: 'x'.repeat(9000) });
    const links = { a: { remoteId: 'r', base: syncFields(long) } };
    const p = planSync([long], [remote('r', { notes: 'x'.repeat(8000) })], links, DAY);
    expect(p).toMatchObject(nothing);
  });
});

describe('planSync, first sync', () => {
  it('sends open tasks and imports open remote ones, due today when undated', () => {
    const p = planSync(
      [task('a'), task('old', { done: true })],
      [
        remote('x', { title: 'From Google', due: '' }),
        remote('y', { title: 'Finished', done: true }),
        remote('z', { title: '  ' }),
      ],
      {},
      DAY,
    );
    expect(p.push).toMatchObject([{ op: 'create', taskId: 'a' }]);
    expect(p.imports).toEqual([
      { remoteId: 'x', fields: { title: 'From Google', notes: '', due: DAY, done: false } },
    ]);
  });

  it('pairs equal titles instead of duplicating, each remote task once', () => {
    const p = planSync(
      [task('a'), task('b', { title: 'Task a' })],
      [remote('r', { notes: 'hello', updated: 500 })],
      {},
      DAY,
    );
    expect(p.imports).toEqual([]);
    expect(p.links.a?.remoteId).toBe('r');
    expect(p.patches).toEqual([{ taskId: 'a', fields: { notes: 'hello' } }]);
    expect(p.push).toMatchObject([{ op: 'create', taskId: 'b' }]);
  });
});
