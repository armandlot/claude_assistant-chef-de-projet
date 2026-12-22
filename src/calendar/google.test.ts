import { describe, expect, it, vi } from 'vitest';
import { personalSlotEvent } from '../domain/labels';
import {
  GoogleCalendar,
  GOOGLE_CALENDAR_SCOPE,
  googleAuthUrl,
  mapGoogleEvent,
  parseGoogleRedirect,
} from './google';

const DAY = '2026-12-21';
const iso = (h: number, m = 0) => new Date(2026, 11, 21, h, m).toISOString();

function fakeFetch(responses: unknown[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const body = responses.shift() ?? {};
    return new Response(JSON.stringify(body), { status: 200 });
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

describe('mapGoogleEvent', () => {
  it('maps timed events to minutes and flags app bookings', () => {
    expect(
      mapGoogleEvent(
        {
          id: 'a',
          summary: 'Stand-up',
          start: { dateTime: iso(9, 30) },
          end: { dateTime: iso(9, 45) },
        },
        DAY,
      ),
    ).toEqual({ id: 'a', title: 'Stand-up', start: 570, end: 585, bookedByApp: false });

    expect(
      mapGoogleEvent(
        {
          id: 'b',
          start: { dateTime: iso(14) },
          end: { dateTime: iso(15) },
          extendedProperties: { private: { app: 'po-pocket' } },
        },
        DAY,
      )?.bookedByApp,
    ).toBe(true);
  });

  it('ignores cancelled, free ("transparent") and declined events', () => {
    const base = { id: 'x', start: { dateTime: iso(9) }, end: { dateTime: iso(10) } };
    expect(mapGoogleEvent({ ...base, status: 'cancelled' }, DAY)).toBeNull();
    expect(mapGoogleEvent({ ...base, transparency: 'transparent' }, DAY)).toBeNull();
    expect(
      mapGoogleEvent({ ...base, attendees: [{ self: true, responseStatus: 'declined' }] }, DAY),
    ).toBeNull();
  });

  it('marks all-day events', () => {
    expect(mapGoogleEvent({ id: 'h', start: { date: DAY }, end: { date: DAY } }, DAY)?.allDay).toBe(
      true,
    );
  });

  it('clips events that cross midnight', () => {
    const e = mapGoogleEvent(
      {
        id: 'n',
        start: { dateTime: iso(23) },
        end: { dateTime: new Date(2026, 11, 22, 1).toISOString() },
      },
      DAY,
    );
    expect(e?.end).toBe(1440);
  });
});

describe('Google sign-in redirect', () => {
  it('builds a token request for the calendar.events scope only, back to the app root', () => {
    const url = new URL(
      googleAuthUrl('cid.apps.googleusercontent.com', 'https://po.example/', 's1'),
    );
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('response_type')).toBe('token');
    expect(url.searchParams.get('scope')).toBe(GOOGLE_CALENDAR_SCOPE);
    expect(url.searchParams.get('redirect_uri')).toBe('https://po.example/');
    expect(url.searchParams.get('state')).toBe('s1');
    expect(url.searchParams.has('access_type')).toBe(false); // never a refresh token
  });

  it('reads the token from the fragment only when the state matches', () => {
    const hash = '#access_token=ya29.x&token_type=Bearer&expires_in=3599&state=s1&scope=x';
    expect(parseGoogleRedirect(hash, 's1')).toEqual({
      kind: 'token',
      token: 'ya29.x',
      expiresInSec: 3599,
    });
    expect(parseGoogleRedirect(hash, 'other')).toEqual({ kind: 'error', code: 'denied' });
    expect(parseGoogleRedirect(hash, null)).toEqual({ kind: 'error', code: 'denied' });
  });

  it('reports a refusal and ignores normal app routes', () => {
    expect(parseGoogleRedirect('#error=access_denied&state=s1', 's1')).toEqual({
      kind: 'error',
      code: 'denied',
    });
    expect(parseGoogleRedirect('#/today', 's1')).toEqual({ kind: 'none' });
    expect(parseGoogleRedirect('', null)).toEqual({ kind: 'none' });
  });
});

describe('GoogleCalendar', () => {
  it('sends the user to sign in when no token is held', async () => {
    let signedInWith = '';
    const cal = new GoogleCalendar('cid', fakeFetch([]).fn, (id) => (signedInWith = id));
    void cal.connect();
    await Promise.resolve();
    expect(signedInWith).toBe('cid');
    expect(cal.isConnected()).toBe(false);
  });

  it('writes a personal slot with the code only, tagged as an app event', async () => {
    const { fn, calls } = fakeFetch([{ id: 'evt1' }]);
    const cal = GoogleCalendar.withToken('client-id', 'tok', 3600, fn);
    const id = await cal.createEvent(DAY, { start: 1080, end: 1140 }, personalSlotEvent('P1'));
    expect(id).toBe('evt1');
    const call = calls[0]!;
    expect(call.init.method).toBe('POST');
    expect((call.init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    const body = JSON.parse(String(call.init.body));
    expect(body.summary).toBe('Busy · P1');
    expect(body.extendedProperties.private.app).toBe('po-pocket');
    expect(new Date(body.start.dateTime).getHours()).toBe(18);
  });

  it('refuses calls once the token has expired', async () => {
    const cal = GoogleCalendar.withToken('client-id', 'tok', -1, fakeFetch([]).fn);
    await expect(cal.listEvents(DAY)).rejects.toMatchObject({ code: 'expired' });
  });

  it('reports Google as unreachable when the network fails', async () => {
    const failing = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const cal = GoogleCalendar.withToken('client-id', 'tok', 3600, failing);
    await expect(cal.listEvents(DAY)).rejects.toMatchObject({ code: 'unreachable' });
  });

  it('revokes the token on disconnect', async () => {
    const { fn, calls } = fakeFetch([{}]);
    const cal = GoogleCalendar.withToken('client-id', 'tok', 3600, fn);
    cal.disconnect();
    expect(cal.isConnected()).toBe(false);
    expect(calls[0]?.url).toBe('https://oauth2.googleapis.com/revoke?token=tok');
  });
});
