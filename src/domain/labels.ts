import { workBlocks } from './rhythm';
import type { LegendEntry, Task } from './types';

/** Marker stored in the event's private properties so the app can recognise its own bookings. */
export const APP_EVENT_MARKER = 'po-pocket';

export interface CalendarEventDraft {
  summary: string;
  description: string;
}

/**
 * Event text for a personal slot. Only the code and neutral wording go to the (often shared)
 * work calendar. The legend's meaning ("Padel") is never part of the output.
 */
export function personalSlotEvent(code: string): CalendarEventDraft {
  const safe = code.trim().slice(0, 12) || 'P';
  return { summary: `Busy · ${safe}`, description: '' };
}

/** Event text for a work task: the task title is fine to share; the description stays local. */
export function taskSlotEvent(task: Pick<Task, 'title'>, slotMin?: number): CalendarEventDraft {
  const rhythm = slotMin
    ? workBlocks(slotMin)
        .map((b) => `${b.work} min focus, ${b.pause} min break`)
        .join('\n') + '\n'
    : '';
  return { summary: `Focus: ${task.title}`, description: `${rhythm}Booked with PO Pocket` };
}

/** Local-only lookup of a code's meaning, for display on this device. */
export function legendMeaning(legend: readonly LegendEntry[], code: string): string | undefined {
  return legend.find((l) => l.code.toLowerCase() === code.trim().toLowerCase())?.meaning;
}

/** The code of a personal slot event (`"Busy · P1"` -> `"P1"`), or `undefined` for other events. */
export function personalCodeOf(title: string): string | undefined {
  return /^Busy · (.+)$/.exec(title)?.[1];
}
