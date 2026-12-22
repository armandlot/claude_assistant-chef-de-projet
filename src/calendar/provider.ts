import type { CalendarEventDraft } from '../domain/labels';
import type { CalendarEvent, DateStr, Interval } from '../domain/types';

/**
 * A calendar the app can read the day from and write booked slots into.
 * v1 ships Google Calendar and an in-memory demo calendar; Outlook would be another implementation.
 */
export interface CalendarProvider {
  readonly id: string;
  /** Human name shown in the UI, e.g. "Google Calendar". */
  readonly label: string;
  /** True when the provider is simulated (demo); the UI labels it clearly. */
  readonly simulated: boolean;
  /** Starts the connection. May open a consent popup; must be called from a user gesture. */
  connect(): Promise<void>;
  disconnect(): void;
  isConnected(): boolean;
  /** Events of the day, in minutes since local midnight, clipped to the day. */
  listEvents(day: DateStr): Promise<CalendarEvent[]>;
  /** Writes an event and returns its id. */
  createEvent(day: DateStr, slot: Interval, draft: CalendarEventDraft): Promise<string>;
  deleteEvent(id: string): Promise<void>;
}

/** Known reasons a calendar connection fails; the UI shows a translated message for each. */
export type CalendarErrorCode =
  'expired' | 'popup_blocked' | 'popup_closed' | 'denied' | 'unreachable';

export class CalendarAuthError extends Error {
  constructor(
    readonly code: CalendarErrorCode,
    detail?: string,
  ) {
    super(detail ?? code);
  }
}
