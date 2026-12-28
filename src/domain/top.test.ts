import { describe, expect, it } from 'vitest';
import { suggestTop, topTasks } from './top';
import type { Task } from './types';

const task = (id: string, p: Partial<Task> = {}): Task => ({
  id,
  title: id,
  typeId: 'standard',
  dueDate: '2026-12-28',
  important: false,
  urgent: false,
  done: false,
  createdAt: 1,
  ...p,
});

describe('top 3', () => {
  it('is per day and keeps finished tasks visible', () => {
    const tasks = [
      task('a', { topDate: '2026-12-28', done: true }),
      task('b', { topDate: '2026-12-27' }),
      task('c'),
    ];
    expect(topTasks(tasks, '2026-12-28').map((t) => t.id)).toEqual(['a']);
  });

  it('suggests at most three tasks, important before merely urgent', () => {
    const sorted = [
      task('u1', { urgent: true }),
      task('i1', { important: true }),
      task('i2', { important: true }),
      task('x'),
    ];
    expect(suggestTop(sorted)).toEqual(['i1', 'i2', 'u1']);
  });
});
