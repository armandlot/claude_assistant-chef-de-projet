import { APP_EVENT_MARKER, type CalendarEventDraft } from '../domain/labels';
import { atMinutes, fromDateStr, addDays, minutesInDay } from '../domain/time';
import type { CalendarEvent, DateStr, Interval } from '../domain/types';
import { CalendarAuthError, type CalendarProvider } from './provider';

/** Smallest scope that can both read the day's events and write new ones. */
export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const GIS_SRC = 'https://accounts.google.com/gsi/client';

/** Minimal typing of the Google Identity Services token client we use. */
interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}
interface TokenClient {
  requestAccessToken(overrides?: { prompt?: string }): void;
}
interface GoogleOAuth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (r: TokenResponse) => void;
    error_callback?: (e: { type: string; message?: string }) => void;
  }): TokenClient;
  revoke(token: string, done?: () => void): void;
}
declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth2 } };
  }
}

interface GoogleEvent {
  id: string;
  summary?: string;
  status?: string;
  transparency?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: { self?: boolean; responseStatus?: string }[];
  extendedProperties?: { private?: Record<string, string> };
}

export function googleClientId(): string {
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();
}

export function googleCalendarAvailable(): boolean {
  return googleClientId() !== '';
}

let gisLoading: Promise<GoogleOAuth2> | null = null;

/** Loads the Google Identity Services script on demand (only when the user asks to connect). */
function loadGis(): Promise<GoogleOAuth2> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google.accounts.oauth2);
  gisLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () =>
      window.google?.accounts?.oauth2
        ? resolve(window.google.accounts.oauth2)
        : reject(new CalendarAuthError('unreachable'));
    s.onerror = () => {
      gisLoading = null;
      reject(new CalendarAuthError('unreachable'));
    };
    document.head.appendChild(s);
  });
  return gisLoading;
}

/** Converts a Google event into the app's minutes-in-day model; `null` if it should be ignored. */
export function mapGoogleEvent(e: GoogleEvent, day: DateStr): CalendarEvent | null {
  if (e.status === 'cancelled' || e.transparency === 'transparent') return null;
  if (e.attendees?.some((a) => a.self && a.responseStatus === 'declined')) return null;
  const bookedByApp = e.extendedProperties?.private?.app === APP_EVENT_MARKER;
  if (e.start?.date) {
    return { id: e.id, title: e.summary ?? '', start: 0, end: 24 * 60, allDay: true, bookedByApp };
  }
  if (!e.start?.dateTime || !e.end?.dateTime) return null;
  return {
    id: e.id,
    title: e.summary ?? '',
    start: minutesInDay(new Date(e.start.dateTime), day),
    end: minutesInDay(new Date(e.end.dateTime), day),
    bookedByApp,
  };
}

/**
 * Google Calendar through Google Identity Services (token model) and direct REST calls.
 * The access token lives only in this object's memory: no storage, no refresh token, no backend.
 */
export class GoogleCalendar implements CalendarProvider {
  readonly id = 'google';
  readonly label = 'Google Calendar';
  readonly simulated = false;
  #token: string | null = null;
  #expiresAt = 0;

  constructor(
    private readonly clientId: string,
    private readonly fetchFn: typeof fetch = (...args) => fetch(...args),
    private readonly gis: () => Promise<GoogleOAuth2> = loadGis,
  ) {}

  async connect(): Promise<void> {
    const oauth2 = await this.gis();
    const response = await new Promise<TokenResponse>((resolve, reject) => {
      const client = oauth2.initTokenClient({
        client_id: this.clientId,
        scope: GOOGLE_CALENDAR_SCOPE,
        callback: resolve,
        error_callback: (err) =>
          reject(
            new CalendarAuthError(
              err.type === 'popup_failed_to_open' ? 'popup_blocked' : 'popup_closed',
              err.message,
            ),
          ),
      });
      client.requestAccessToken({ prompt: '' });
    });
    if (!response.access_token) {
      throw new CalendarAuthError('denied', response.error_description ?? response.error);
    }
    this.#token = response.access_token;
    this.#expiresAt = Date.now() + (response.expires_in ?? 3600) * 1000;
  }

  /** For tests: inject a token without the popup. */
  setTokenForTests(token: string, ttlSec = 3600): void {
    this.#token = token;
    this.#expiresAt = Date.now() + ttlSec * 1000;
  }

  disconnect(): void {
    const token = this.#token;
    this.#token = null;
    this.#expiresAt = 0;
    if (token) window.google?.accounts?.oauth2?.revoke(token);
  }

  isConnected(): boolean {
    return this.#token !== null && Date.now() < this.#expiresAt;
  }

  async #call(url: string, init: RequestInit = {}): Promise<Response> {
    if (!this.isConnected()) throw new CalendarAuthError('expired');
    const res = await this.fetchFn(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.#token}`,
        'Content-Type': 'application/json',
        ...init.headers,
      },
    });
    if (res.status === 401) {
      this.#token = null;
      throw new CalendarAuthError('expired');
    }
    if (!res.ok) throw new Error(`Google Calendar error ${res.status}`);
    return res;
  }

  async listEvents(day: DateStr): Promise<CalendarEvent[]> {
    const params = new URLSearchParams({
      timeMin: fromDateStr(day).toISOString(),
      timeMax: fromDateStr(addDays(day, 1)).toISOString(),
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: '100',
      fields:
        'items(id,summary,status,transparency,start,end,attendees(self,responseStatus),extendedProperties)',
    });
    const res = await this.#call(`${API}?${params}`);
    const body = (await res.json()) as { items?: GoogleEvent[] };
    return (body.items ?? [])
      .map((e) => mapGoogleEvent(e, day))
      .filter((e): e is CalendarEvent => e !== null);
  }

  async createEvent(day: DateStr, slot: Interval, draft: CalendarEventDraft): Promise<string> {
    const body = {
      summary: draft.summary,
      description: draft.description || undefined,
      start: { dateTime: atMinutes(day, slot.start).toISOString() },
      end: { dateTime: atMinutes(day, slot.end).toISOString() },
      extendedProperties: { private: { app: APP_EVENT_MARKER } },
      reminders: { useDefault: false },
    };
    const res = await this.#call(API, { method: 'POST', body: JSON.stringify(body) });
    return ((await res.json()) as { id: string }).id;
  }

  async deleteEvent(id: string): Promise<void> {
    await this.#call(`${API}/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }
}

export function createGoogleCalendar(): GoogleCalendar | null {
  const id = googleClientId();
  return id ? new GoogleCalendar(id) : null;
}
