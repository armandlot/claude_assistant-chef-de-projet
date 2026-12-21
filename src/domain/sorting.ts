import { QUADRANT_RANK, quadrantOf } from './eisenhower';
import type { DateStr, Task } from './types';

/**
 * Tasks to show on a given day: open tasks whose start date (if any) has arrived.
 * Overdue tasks stay visible. Tasks already booked on another day are hidden.
 */
export function tasksForDay(tasks: readonly Task[], day: DateStr): Task[] {
  return tasks.filter(
    (t) =>
      !t.done && (!t.startDate || t.startDate <= day) && (!t.scheduled || t.scheduled.date <= day),
  );
}

/** Eisenhower quadrant first (Do, Plan, Delegate, Drop), then due date, then creation order. */
export function compareTasks(a: Task, b: Task): number {
  const qa = QUADRANT_RANK[quadrantOf(a.important, a.urgent)];
  const qb = QUADRANT_RANK[quadrantOf(b.important, b.urgent)];
  if (qa !== qb) return qa - qb;
  if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
  return a.createdAt - b.createdAt;
}

export function sortedTasksForDay(tasks: readonly Task[], day: DateStr): Task[] {
  return tasksForDay(tasks, day).sort(compareTasks);
}
