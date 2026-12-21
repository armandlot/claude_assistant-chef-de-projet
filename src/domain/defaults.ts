import type { Settings, TaskType } from './types';

export const DEFAULT_TASK_TYPES: TaskType[] = [
  { id: 'quick-win', name: 'Quick win', durationMin: 15 },
  { id: 'standard', name: 'Standard task', durationMin: 45 },
  { id: 'big', name: 'Big task', durationMin: 90 },
  { id: 'time-consuming', name: 'Time-consuming', durationMin: 120 },
  { id: 'team-project', name: 'Team project', durationMin: 60 },
  { id: 'peer-check', name: 'Needs peer check', durationMin: 30 },
];

export const DEFAULT_SETTINGS: Settings = {
  language: 'en',
  defaultDurationMin: 45,
  bufferAfterMeetingMin: 10,
  workStart: 8 * 60,
  workEnd: 19 * 60,
  protectedRanges: [
    { id: 'lunch', label: 'Lunch', start: 12 * 60, end: 14 * 60, weekdays: [1, 2, 3, 4, 5] },
  ],
  legend: [],
  taskConnector: 'internal',
  mic: 'off',
  micIntroSeen: false,
};

export function durationFor(
  typeId: string,
  types: readonly TaskType[],
  fallbackMin: number,
): number {
  return types.find((t) => t.id === typeId)?.durationMin ?? fallbackMin;
}
