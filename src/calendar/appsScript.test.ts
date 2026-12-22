import { describe, expect, it, vi } from 'vitest';
import { personalSlotEvent } from '../domain/labels';
import {
  AppsScriptCalendar,
  bridgeScript,
  connectionCode,
  mapScriptEvent,
  newBridgeKey,
  parseCalendarLink,
} from './appsScript';

const DAY = '2026-12-21';
const URL_OK = 'https://script.google.com/macros/s/AKfycbx_abc-123/exec';
const KEY = '0123456789abcdef0123456789abcdef';
const iso = (h: number, m = 0) => new Date(2026, 11, 21, h, m).toISOString();

function fakeFetch(responses: (object | string)[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const body = responses.shift() ?? { ok: true };
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200 });
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

describe('calendar link setup', () => {
  it('makes a 128-bit hex key, different each time', () => {
    const a = newBridgeKey();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(newBridgeKey()).not.toBe(a);
  });

  it('accepts only Apps Script web app URLs, personal or Workspace', () => {
    expect(parseCalendarLink(` ${URL_OK} `, KEY)).toEqual({ url: URL_OK, key: KEY });
    const ws = 'https://script.google.com/a/macros/acme.com/s/AKfy_x/exec';
    expect(parseCalendarLink(ws, KEY)?.url).toBe(ws);
    expect(parseCalendarLink('https://script.google.com/macros/s/AKfy/dev', KEY)).toBeNull();
    expect(parseCalendarLink('https://evil.example/macros/s/AKfy/exec', KEY)).toBeNull();
    expect(parseCalendarLink('hello', KEY)).toBeNull();
  });

  it('round-trips a connection code for another device', () => {
    const other = 'fedcba9876543210fedcba9876543210';
    const code = connectionCode({ url: URL_OK, key: other });
    expect(parseCalendarLink(code, KEY)).toEqual({ url: URL_OK, key: other });
  });

  it('embeds the key in the script, which only deletes events the app booked', () => {
    const src = bridgeScript(KEY);
    expect(src).toContain(`const KEY = '${KEY}';`);
    expect(src).toContain("ev.getTag('app') === 'po-pocket') ev.deleteEvent()");
    expect(src).toContain('function doPost(e)');
  });
});

describe('mapScriptEvent', () => {
  it('maps timed, all-day, declined and app events', () => {
    expect(
      mapScriptEvent({ id: 'a', title: 'Stand-up', start: iso(9, 30), end: iso(9, 45) }, DAY),
    ).toEqual({ id: 'a', title: 'Stand-up', start: 570, end: 585, bookedByApp: false });
    expect(
      mapScriptEvent({ id: 'b', title: 'Off', start: iso(0), end: iso(0), allDay: true }, DAY),
    ).toMatchObject({ start: 0, end: 1440, allDay: true });
    expect(
      mapScriptEvent({ id: 'c', title: 'x', start: iso(10), end: iso(11), declined: true }, DAY),
    ).toBeNull();
    expect(
      mapScriptEvent({ id: 'd', title: 'Busy · P1', start: iso(18), end: iso(19), app: true }, DAY),
    ).toMatchObject({ bookedByApp: true });
  });
});

describe('AppsScriptCalendar', () => {
  const link = { url: URL_OK, key: KEY };

  it('sends simple text POSTs with the key, without credentials or custom headers', async () => {
    const { fn, calls } = fakeFetch([{ ok: true, version: 1 }]);
    const cal = new AppsScriptCalendar(link, fn);
    await cal.connect();
    expect(cal.isConnected()).toBe(true);
    const call = calls[0]!;
    expect(call.url).toBe(URL_OK);
    expect(call.init.method).toBe('POST');
    expect(call.init.headers).toBeUndefined();
    expect(call.init.credentials).toBeUndefined();
    expect(JSON.parse(String(call.init.body))).toEqual({ action: 'ping', key: KEY });
  });

  it('lists the day sorted and writes a personal slot with the code only', async () => {
    const { fn, calls } = fakeFetch([
      {
        ok: true,
        events: [
          { id: '2', title: 'Review', start: iso(14), end: iso(15) },
          { id: '1', title: 'Stand-up', start: iso(9), end: iso(9, 15) },
        ],
      },
      { ok: true, id: 'new@google.com' },
    ]);
    const cal = new AppsScriptCalendar(link, fn);
    expect((await cal.listEvents(DAY)).map((e) => e.id)).toEqual(['1', '2']);
    const id = await cal.createEvent(DAY, { start: 1080, end: 1140 }, personalSlotEvent('P1'));
    expect(id).toBe('new@google.com');
    const body = JSON.parse(String(calls[1]!.init.body));
    expect(body.action).toBe('create');
    expect(body.title).toBe('Busy · P1');
    expect(new Date(body.start).getHours()).toBe(18);
  });

  it('reports a wrong key, a page that is not public, a script error and no network', async () => {
    await expect(
      new AppsScriptCalendar(link, fakeFetch([{ ok: false, error: 'key' }]).fn).connect(),
    ).rejects.toMatchObject({ code: 'link_key' });
    await expect(
      new AppsScriptCalendar(link, fakeFetch(['<html>Sign in</html>']).fn).connect(),
    ).rejects.toMatchObject({ code: 'link_access' });
    await expect(
      new AppsScriptCalendar(link, fakeFetch([{ ok: false, error: 'script' }]).fn).connect(),
    ).rejects.toMatchObject({ code: 'link_script' });
    const offline = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    await expect(new AppsScriptCalendar(link, offline).connect()).rejects.toMatchObject({
      code: 'unreachable',
    });
  });
});
