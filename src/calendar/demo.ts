import type { CalendarEventDraft } from '../domain/labels';
import type { CalendarEvent, DateStr, Interval } from '../domain/types';
import type { Db } from '../storage/db';
import { getFlag, setFlag } from '../storage/repo';
import type { CalendarProvider } from './provider';

export const DEMO_EVENTS_FLAG = 'demoEvents';

export interface StoredDemoEvents {
  day: DateStr;
  events: CalendarEvent[];
}

/**
 * In-browser fake calendar for the demo. Events live in the demo database only, so bookings
 * survive a reload and "Reset demo" restores the fictional day.
 */
export class DemoCalendar implements CalendarProvider {
  readonly id = 'demo';
  readonly label = 'Demo calendar';
  readonly simulated = true;
  #connected = false;

  constructor(private readonly db: Db) {}

  async connect(): Promise<void> {
    this.#connected = true;
  }

  disconnect(): void {
    this.#connected = false;
  }

  isConnected(): boolean {
    return this.#connected;
  }

  async #load(): Promise<StoredDemoEvents | undefined> {
    return getFlag<StoredDemoEvents>(this.db, DEMO_EVENTS_FLAG);
  }

  async listEvents(day: DateStr): Promise<CalendarEvent[]> {
    const stored = await this.#load();
    if (!stored || stored.day !== day) return [];
    return [...stored.events].sort((a, b) => a.start - b.start);
  }

  async createEvent(day: DateStr, slot: Interval, draft: CalendarEventDraft): Promise<string> {
    const stored = (await this.#load()) ?? { day, events: [] };
    const id = `demo-${crypto.randomUUID()}`;
    const events = stored.day === day ? stored.events : [];
    events.push({ id, title: draft.summary, start: slot.start, end: slot.end, bookedByApp: true });
    await setFlag(this.db, DEMO_EVENTS_FLAG, { day, events });
    return id;
  }

  async deleteEvent(id: string): Promise<void> {
    const stored = await this.#load();
    if (!stored) return;
    stored.events = stored.events.filter((e) => e.id !== id);
    await setFlag(this.db, DEMO_EVENTS_FLAG, stored);
  }
}
