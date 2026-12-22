import { APP_EVENT_MARKER, type CalendarEventDraft } from '../domain/labels';
import { atMinutes, fromDateStr, addDays, minutesInDay } from '../domain/time';
import type { CalendarEvent, DateStr, Interval } from '../domain/types';
import { CalendarAuthError, type CalendarProvider } from './provider';

/** Smallest scope that can both read the day's events and write new ones. */
export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
/** Anti-forgery value for the sign-in round trip. Only this random nonce is kept, never a token. */
const STATE_KEY = 'po-pocket:google-oauth-state';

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

/**
 * Where Google sends the user back after sign-in: the app's own root URL. It must be listed, exactly,
 * under "Authorized redirect URIs" of the OAuth client.
 */
export function googleRedirectUri(origin = window.location.origin): string {
  return `${origin}${import.meta.env.BASE_URL ?? '/'}`;
}

/**
 * Sign-in URL for Google's OAuth 2.0 flow for browser apps (token in the URL fragment).
 * A full-page redirect is used instead of a popup: popups are unreliable in installed PWAs,
 * especially on phones, while a redirect works the same in a tab and in the installed app.
 */
export function googleAuthUrl(clientId: string, redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'token',
    scope: GOOGLE_CALENDAR_SCOPE,
    include_granted_scopes: 'true',
    state,
  });
  return `${AUTH_URL}?${params}`;
}

/** Leaves the app for Google's sign-in page; Google sends the user back with a short-lived token. */
export function startGoogleSignIn(clientId: string): void {
  const state = crypto.randomUUID();
  sessionStorage.setItem(STATE_KEY, state);
  window.location.assign(googleAuthUrl(clientId, googleRedirectUri(), state));
}

export type GoogleRedirectResult =
  | { kind: 'none' }
  | { kind: 'token'; token: string; expiresInSec: number }
  | { kind: 'error'; code: 'denied' };

/**
 * Reads Google's answer from the URL fragment after sign-in (`#access_token=…&state=…` or
 * `#error=…`). Pure: the caller removes the fragment from the address bar right away.
 */
export function parseGoogleRedirect(
  hash: string,
  expectedState: string | null,
): GoogleRedirectResult {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const token = params.get('access_token');
  const error = params.get('error');
  if (!token && !error) return { kind: 'none' };
  if (!expectedState || params.get('state') !== expectedState)
    return { kind: 'error', code: 'denied' };
  if (error || !token) return { kind: 'error', code: 'denied' };
  return { kind: 'token', token, expiresInSec: Number(params.get('expires_in')) || 3600 };
}

/**
 * Call once at startup, before routing: consumes a sign-in answer if the app was just reopened by
 * Google, and cleans the address bar so the token never stays in the URL or the history.
 */
export function consumeGoogleRedirect(): GoogleRedirectResult {
  const result = parseGoogleRedirect(window.location.hash, sessionStorage.getItem(STATE_KEY));
  if (result.kind !== 'none') {
    sessionStorage.removeItem(STATE_KEY);
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/today`);
  }
  return result;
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
 * Google Calendar with direct REST calls. The access token comes from the sign-in redirect and lives
 * only in this object's memory: no storage, no refresh token, no backend. It expires within the hour;
 * signing in again is one tap (Google remembers the consent).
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
    private readonly signIn: (clientId: string) => void = startGoogleSignIn,
  ) {}

  /** A provider already holding the token returned by the sign-in redirect. */
  static withToken(
    clientId: string,
    token: string,
    expiresInSec: number,
    fetchFn?: typeof fetch,
  ): GoogleCalendar {
    const cal = new GoogleCalendar(clientId, fetchFn);
    cal.#token = token;
    cal.#expiresAt = Date.now() + expiresInSec * 1000;
    return cal;
  }

  /** Without a valid token, leaves for Google's sign-in page; the app reopens connected. */
  async connect(): Promise<void> {
    if (this.isConnected()) return;
    this.signIn(this.clientId);
    // The page is navigating away; never resolve so the UI does not flash an error meanwhile.
    await new Promise<never>(() => {});
  }

  disconnect(): void {
    const token = this.#token;
    this.#token = null;
    this.#expiresAt = 0;
    if (token) {
      void this.fetchFn(`${REVOKE_URL}?token=${encodeURIComponent(token)}`, {
        method: 'POST',
      }).catch(() => {});
    }
  }

  isConnected(): boolean {
    return this.#token !== null && Date.now() < this.#expiresAt;
  }

  async #call(url: string, init: RequestInit = {}): Promise<Response> {
    if (!this.isConnected()) throw new CalendarAuthError('expired');
    let res: Response;
    try {
      res = await this.fetchFn(url, {
        ...init,
        headers: {
          Authorization: `Bearer ${this.#token}`,
          'Content-Type': 'application/json',
          ...init.headers,
        },
      });
    } catch {
      throw new CalendarAuthError('unreachable');
    }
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
