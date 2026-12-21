import { describe, expect, it } from 'vitest';
import { sortedTasksForDay, tasksForDay } from './sorting';
import type { Task } from './types';

let seq = 0;
function task(p: Partial<Task>): Task {
  seq += 1;
  return {
    id: `t${seq}`,
    title: `Task ${seq}`,
    typeId: 'standard',
    dueDate: '2026-12-25',
    important: false,
    urgent: false,
    done: false,
    createdAt: seq,
    ...p,
  };
}

const DAY = '2026-12-21';

describe('tasksForDay', () => {
  it('hides done tasks, future starts and tasks booked on a later day', () => {
    const open = task({});
    const done = task({ done: true });
    const later = task({ startDate: '2026-12-22' });
    const startsToday = task({ startDate: DAY });
    const bookedTomorrow = task({ scheduled: { date: '2026-12-22', start: 600, end: 645 } });
    const bookedToday = task({ scheduled: { date: DAY, start: 600, end: 645 } });
    const result = tasksForDay([open, done, later, startsToday, bookedTomorrow, bookedToday], DAY);
    expect(result.map((t) => t.id)).toEqual([open.id, startsToday.id, bookedToday.id]);
  });

  it('keeps overdue tasks visible', () => {
    const overdue = task({ dueDate: '2026-12-01' });
    expect(tasksForDay([overdue], DAY)).toHaveLength(1);
  });
});

describe('sortedTasksForDay', () => {
  it('sorts by quadrant, then due date, then creation order', () => {
    const drop = task({ dueDate: '2026-12-21' });
    const planLate = task({ important: true, dueDate: '2026-12-30' });
    const doFirst = task({ important: true, urgent: true, dueDate: '2026-12-28' });
    const delegate = task({ urgent: true, dueDate: '2026-12-22' });
    const planSoon = task({ important: true, dueDate: '2026-12-23' });
    const planSoonLater = task({ important: true, dueDate: '2026-12-23' });

    const ids = sortedTasksForDay(
      [drop, planLate, doFirst, delegate, planSoonLater, planSoon],
      DAY,
    ).map((t) => t.id);

    expect(ids).toEqual([
      doFirst.id,
      planSoon.id,
      planSoonLater.id,
      planLate.id,
      delegate.id,
      drop.id,
    ]);
  });

  it('does not mutate the input', () => {
    const a = task({});
    const b = task({ important: true, urgent: true });
    const input = [a, b];
    sortedTasksForDay(input, DAY);
    expect(input).toEqual([a, b]);
  });
});
