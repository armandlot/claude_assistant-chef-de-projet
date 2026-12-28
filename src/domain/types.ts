import type { PomodoroConfig } from './pomodoro';

/** A calendar day in local time, formatted `YYYY-MM-DD`. */
export type DateStr = string;
/** Minutes since local midnight (0 to 1440). */
export type Minutes = number;

/** Half-open interval `[start, end)` in minutes since local midnight. */
export interface Interval {
  start: Minutes;
  end: Minutes;
}

export interface TaskType {
  id: string;
  name: string;
  /**
   * Slot length for tasks of this type, break included, in multiples of 30 (see `rhythm.ts`), so
   * the user never types a duration.
   */
  durationMin: number;
}

export interface ScheduledSlot {
  date: DateStr;
  start: Minutes;
  end: Minutes;
  /** Id of the calendar event written for this slot, when a calendar is connected. */
  eventId?: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  typeId: string;
  /** The date by which the task absolutely must be done. */
  dueDate: DateStr;
  startDate?: DateStr;
  important: boolean;
  urgent: boolean;
  done: boolean;
  createdAt: number;
  /** Last change to a synced field (title, description, due date, done); settles sync conflicts. */
  updatedAt?: number;
  scheduled?: ScheduledSlot;
  /** When an AI (own key or copy-paste) last reviewed this task; unreviewed tasks go in the next prompt. */
  reviewedAt?: number;
  /** Set to a day when the task is one of that day's top 3. */
  topDate?: DateStr;
  /** Optional, how the user feels about the task. Stays out of the calendar. */
  feeling?: Feeling;
}

/** 1 = looking forward to it ... 5 = dreading it. */
export type Feeling = 1 | 2 | 3 | 4 | 5;

/** 0 = Sunday ... 6 = Saturday, like `Date.prototype.getDay()`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface ProtectedRange {
  id: string;
  /** Private label, shown only on this device (e.g. "Lunch"). */
  label: string;
  start: Minutes;
  end: Minutes;
  weekdays: Weekday[];
}

/** One entry of the private legend: the code goes to the calendar, the meaning never does. */
export interface LegendEntry {
  code: string;
  meaning: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  start: Minutes;
  end: Minutes;
  /** True for events PO Pocket booked itself (tasks or personal slots). */
  bookedByApp?: boolean;
  allDay?: boolean;
}

export type Language = 'en' | 'fr';
export type MicState = 'off' | 'on' | 'hidden';
export type AiProviderId = 'openai' | 'anthropic' | 'gemini' | 'mistral';

export interface AiSettings {
  provider: AiProviderId;
  /** Stored only in this browser; sent only to the chosen provider. */
  apiKey: string;
  /** Optional model override; each provider has a small default. */
  model?: string;
}

export interface Settings {
  language: Language;
  defaultDurationMin: number;
  bufferAfterMeetingMin: number;
  workStart: Minutes;
  workEnd: Minutes;
  protectedRanges: ProtectedRange[];
  legend: LegendEntry[];
  taskConnector: string;
  mic: MicState;
  micIntroSeen: boolean;
  pomodoro: PomodoroConfig;
  ai?: AiSettings;
  /**
   * The user's own Google Calendar link (an Apps Script in their account). The key is made on this
   * device; `url` is set once the user pasted their deployed script's address. Never exported.
   */
  calendarLink?: { key: string; url?: string };
}
