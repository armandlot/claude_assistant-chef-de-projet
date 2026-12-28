import { compareTasks } from './sorting';
import type { DateStr, Task } from './types';

/** Law of Pareto: a few tasks bring most of the results, so a day has at most three essentials. */
export const MAX_TOP = 3;

/** Today's essentials, done ones included so progress stays visible. */
export function topTasks(tasks: readonly Task[], day: DateStr): Task[] {
  return tasks.filter((t) => t.topDate === day).sort(compareTasks);
}

/** A simple local pick when no AI is used: the first tasks in priority order, important ones first. */
export function suggestTop(sorted: readonly Task[]): string[] {
  const important = sorted.filter((t) => t.important);
  const rest = sorted.filter((t) => !t.important);
  return [...important, ...rest].slice(0, MAX_TOP).map((t) => t.id);
}
