import { describe, expect, it, vi } from 'vitest';
import { personalSlotEvent } from '../domain/labels';
import { GoogleCalendar, GOOGLE_CALENDAR_SCOPE, mapGoogleEvent } from './google';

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

describe('GoogleCalendar', () => {
  it('requests only the calendar.events scope and keeps the token in memory', async () => {
    let scope = '';
    const gis = async () => ({
      initTokenClient: (cfg: { scope: string; callback: (r: object) => void }) => {
        scope = cfg.scope;
        return {
          requestAccessToken: () => cfg.callback({ access_token: 'tok', expires_in: 3599 }),
        };
      },
      revoke: () => {},
    });
    const cal = new GoogleCalendar('client-id', fakeFetch([]).fn, gis);
    await cal.connect();
    expect(scope).toBe(GOOGLE_CALENDAR_SCOPE);
    expect(cal.isConnected()).toBe(true);
  });

  it('writes a personal slot with the code only, tagged as an app event', async () => {
    const { fn, calls } = fakeFetch([{ id: 'evt1' }]);
    const cal = new GoogleCalendar('client-id', fn, async () => {
      throw new Error('unused');
    });
    cal.setTokenForTests('tok');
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
    const cal = new GoogleCalendar('client-id', fakeFetch([]).fn);
    cal.setTokenForTests('tok', -1);
    await expect(cal.listEvents(DAY)).rejects.toMatchObject({ code: 'expired' });
  });
});

describe('GoogleCalendar errors', () => {
  const gisWith =
    (
      behaviour: (cfg: {
        callback: (r: object) => void;
        error_callback?: (e: { type: string }) => void;
      }) => void,
    ) =>
    async () => ({
      initTokenClient: (cfg: {
        callback: (r: object) => void;
        error_callback?: (e: { type: string }) => void;
      }) => ({
        requestAccessToken: () => behaviour(cfg),
      }),
      revoke: () => {},
    });

  it('reports a blocked popup, a closed popup and a refusal with distinct codes', async () => {
    const blocked = new GoogleCalendar(
      'id',
      fakeFetch([]).fn,
      gisWith((c) => c.error_callback?.({ type: 'popup_failed_to_open' })),
    );
    await expect(blocked.connect()).rejects.toMatchObject({ code: 'popup_blocked' });
    const closed = new GoogleCalendar(
      'id',
      fakeFetch([]).fn,
      gisWith((c) => c.error_callback?.({ type: 'popup_closed' })),
    );
    await expect(closed.connect()).rejects.toMatchObject({ code: 'popup_closed' });
    const denied = new GoogleCalendar(
      'id',
      fakeFetch([]).fn,
      gisWith((c) => c.callback({ error: 'access_denied' })),
    );
    await expect(denied.connect()).rejects.toMatchObject({ code: 'denied' });
  });
});
