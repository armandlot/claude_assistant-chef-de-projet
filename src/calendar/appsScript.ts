import { APP_EVENT_MARKER, type CalendarEventDraft } from '../domain/labels';
import { atMinutes, fromDateStr, addDays, minutesInDay } from '../domain/time';
import type { CalendarEvent, DateStr, Interval } from '../domain/types';
import { CalendarAuthError, type CalendarProvider } from './provider';

/**
 * "Your own calendar link": a tiny Google Apps Script that the user installs in their own Google
 * account and deploys as a web app. PO Pocket calls it with a random key that only the user's copy
 * of the script knows. No Google Cloud project, no OAuth client, no test-user list, no backend of
 * ours: the script runs in the user's account, under their authorization, and they can delete it.
 */

/** Bump when the script changes in a way the app depends on. */
export const BRIDGE_VERSION = 2;

/** The only Google Tasks list the script reads or changes. */
export const TASK_LIST_NAME = 'PO Pocket';

/** Web app URLs of a deployed Apps Script, for personal and Google Workspace accounts. */
const WEB_APP_URL =
  /^https:\/\/script\.google\.com\/(?:a\/macros\/[^/\s]+|macros)\/s\/[\w-]+\/exec$/;

export interface CalendarLink {
  /** The script's web app URL, ending with /exec. */
  url: string;
  /** Random secret embedded in the user's copy of the script. */
  key: string;
}

/** A fresh random key (128 bits, hex). */
export function newBridgeKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Reads what the user pasted: either the web app URL alone (the key is the one this device made for
 * the script), or a connection code from another device: the URL followed by `#key=…`.
 * Returns null when it is not an Apps Script web app URL.
 */
export function parseCalendarLink(input: string, currentKey: string): CalendarLink | null {
  const text = input.trim();
  const [url = '', fragment = ''] = text.split('#');
  if (!WEB_APP_URL.test(url)) return null;
  const key = new URLSearchParams(fragment).get('key') ?? currentKey;
  if (!/^[0-9a-f]{32}$/.test(key)) return null;
  return { url, key };
}

/** The code to set up another device with the same script: URL plus key in the fragment. */
export function connectionCode(link: CalendarLink): string {
  return `${link.url}#key=${link.key}`;
}

/** The Apps Script source the user pastes into script.google.com, with their key inside. */
export function bridgeScript(key: string): string {
  return `// PO Pocket · your own calendar link (version ${BRIDGE_VERSION})
// Runs in YOUR Google account. Only the PO Pocket app that holds this key can use it.
// Calendar: it reads the events of a day, and creates or deletes ONLY the events PO Pocket booked.
// Google Tasks (optional, needs Services + > Google Tasks API): it only touches the list "${TASK_LIST_NAME}".
// To revoke access: Deploy > Manage deployments > Archive, or delete this project.
const KEY = '${key}';

// Press Run once after pasting: Google then asks for the permissions the script needs.
function authorize() {
  CalendarApp.getDefaultCalendar().getName();
  if (typeof Tasks === 'undefined') console.log('Calendar OK. For Google Tasks: Services + > Google Tasks API > Add, then Run again.');
  else console.log('Calendar OK. Google Tasks OK, list: ' + taskList().title);
}

function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e.postData.contents);
    out = req.key === KEY ? Object.assign({ ok: true }, handle(req)) : { ok: false, error: 'key' };
  } catch (err) {
    out = { ok: false, error: 'script', message: String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput('PO Pocket calendar link is running. Paste this address in the app.');
}

function handle(req) {
  if (req.action === 'ping') return { version: ${BRIDGE_VERSION} };
  if (req.action === 'tasks.pull') return pullTasks();
  if (req.action === 'tasks.push') return pushTasks(req);
  const cal = CalendarApp.getDefaultCalendar();
  if (req.action === 'list') {
    const events = cal.getEvents(new Date(req.from), new Date(req.to)).map(function (ev) {
      return {
        id: ev.getId(),
        title: ev.getTitle(),
        start: ev.getStartTime().toISOString(),
        end: ev.getEndTime().toISOString(),
        allDay: ev.isAllDayEvent(),
        app: ev.getTag('app') === '${APP_EVENT_MARKER}',
        declined: ev.getMyStatus() === CalendarApp.GuestStatus.NO,
      };
    });
    return { events: events };
  }
  if (req.action === 'create') {
    const ev = cal.createEvent(req.title, new Date(req.start), new Date(req.end), {
      description: req.description || '',
    });
    ev.setTag('app', '${APP_EVENT_MARKER}');
    ev.removeAllReminders();
    return { id: ev.getId() };
  }
  if (req.action === 'delete') {
    const ev = cal.getEventById(req.id);
    if (ev && ev.getTag('app') === '${APP_EVENT_MARKER}') ev.deleteEvent();
    return {};
  }
  throw new Error('Unknown action');
}

// The "${TASK_LIST_NAME}" list, created on first use. Other lists are never read or changed.
function taskList() {
  if (typeof Tasks === 'undefined') throw new Error('tasks-service-off');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    let page;
    do {
      const res = Tasks.Tasklists.list({ maxResults: 100, pageToken: page });
      const found = (res.items || []).filter(function (l) { return l.title === '${TASK_LIST_NAME}'; })[0];
      if (found) return found;
      page = res.nextPageToken;
    } while (page);
    return Tasks.Tasklists.insert({ title: '${TASK_LIST_NAME}' });
  } finally {
    lock.releaseLock();
  }
}

function pullTasks() {
  const list = taskList();
  const tasks = [];
  let page;
  do {
    const res = Tasks.Tasks.list(list.id, {
      maxResults: 100, showCompleted: true, showHidden: true, showDeleted: true, pageToken: page,
    });
    (res.items || []).forEach(function (t) {
      tasks.push({
        id: t.id, title: t.title, notes: t.notes, due: t.due,
        status: t.status, updated: t.updated, deleted: !!t.deleted,
      });
    });
    page = res.nextPageToken;
  } while (page);
  return { listId: list.id, tasks: tasks };
}

function pushTasks(req) {
  const listId = taskList().id;
  if (listId !== req.listId) throw new Error('The task list changed, sync again');
  const results = req.ops.map(function (o) {
    try {
      if (o.op === 'delete') {
        Tasks.Tasks.remove(listId, o.id);
        return { ok: true };
      }
      if (o.op === 'create') return { ok: true, id: Tasks.Tasks.insert(o.task, listId).id };
      if (o.task.status === 'needsAction') o.task.completed = null;
      Tasks.Tasks.patch(o.task, listId, o.id);
      return { ok: true, id: o.id };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });
  return { results: results };
}
`;
}

/**
 * One POST with a text/plain body: a "simple" request, so the browser sends no CORS preflight,
 * and no cookies. Apps Script answers through a redirect to googleusercontent.com, which allows
 * any origin.
 */
export async function callBridge<T = object>(
  link: CalendarLink,
  payload: Record<string, unknown>,
  fetchFn: typeof fetch = (...args) => fetch(...args),
): Promise<T> {
  let res: Response;
  try {
    res = await fetchFn(link.url, {
      method: 'POST',
      body: JSON.stringify({ ...payload, key: link.key }),
    });
  } catch {
    throw new CalendarAuthError('unreachable');
  }
  let body: { ok?: boolean; error?: string; message?: string } & T;
  try {
    body = (await res.json()) as typeof body;
  } catch {
    // A Google sign-in or error page instead of JSON: not deployed for "Anyone", or not authorized.
    throw new CalendarAuthError('link_access');
  }
  if (body.ok) return body;
  if (body.error === 'key') throw new CalendarAuthError('link_key');
  throw new CalendarAuthError('link_script', body.message);
}

/** An event as the script returns it. */
export interface ScriptEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay?: boolean;
  app?: boolean;
  declined?: boolean;
}

export function mapScriptEvent(e: ScriptEvent, day: DateStr): CalendarEvent | null {
  if (e.declined) return null;
  if (e.allDay) {
    return { id: e.id, title: e.title, start: 0, end: 24 * 60, allDay: true, bookedByApp: !!e.app };
  }
  return {
    id: e.id,
    title: e.title,
    start: minutesInDay(new Date(e.start), day),
    end: minutesInDay(new Date(e.end), day),
    bookedByApp: !!e.app,
  };
}

/** Google Calendar through the user's own Apps Script link. The link stays until the user removes it. */
export class AppsScriptCalendar implements CalendarProvider {
  readonly id = 'google-link';
  readonly label = 'Google Calendar';
  readonly simulated = false;
  #connected = false;

  constructor(
    readonly link: CalendarLink,
    private readonly fetchFn: typeof fetch = (...args) => fetch(...args),
  ) {}

  /** Checks that the link answers with the right key. */
  async connect(): Promise<void> {
    await this.#call({ action: 'ping' });
    this.#connected = true;
  }

  disconnect(): void {
    this.#connected = false;
  }

  isConnected(): boolean {
    return this.#connected;
  }

  async listEvents(day: DateStr): Promise<CalendarEvent[]> {
    const body = await this.#call<{ events?: ScriptEvent[] }>({
      action: 'list',
      from: fromDateStr(day).toISOString(),
      to: fromDateStr(addDays(day, 1)).toISOString(),
    });
    return (body.events ?? [])
      .map((e) => mapScriptEvent(e, day))
      .filter((e): e is CalendarEvent => e !== null)
      .sort((a, b) => a.start - b.start);
  }

  async createEvent(day: DateStr, slot: Interval, draft: CalendarEventDraft): Promise<string> {
    const body = await this.#call<{ id: string }>({
      action: 'create',
      title: draft.summary,
      description: draft.description ?? '',
      start: atMinutes(day, slot.start).toISOString(),
      end: atMinutes(day, slot.end).toISOString(),
    });
    return body.id;
  }

  async deleteEvent(id: string): Promise<void> {
    await this.#call({ action: 'delete', id });
  }

  #call<T = object>(payload: Record<string, unknown>): Promise<T> {
    return callBridge<T>(this.link, payload, this.fetchFn);
  }
}
