import { durationFor } from '../../domain/defaults';
import { slotLength } from '../../domain/rhythm';
import { MAX_TOP, topTasks } from '../../domain/top';
import { personalSlotEvent, taskSlotEvent } from '../../domain/labels';
import { sameFields, syncFields } from '../../domain/taskSync';
import { toDateStr } from '../../domain/time';
import type { CalendarEvent, Interval, Settings, Task, TaskType } from '../../domain/types';
import { CalendarAuthError, type CalendarProvider } from '../../calendar/provider';
import { AppsScriptCalendar, newBridgeKey, type CalendarLink } from '../../calendar/appsScript';
import { openDb, type Db } from '../../storage/db';
import { dbNameFor, isDemoUrl } from '../../storage/mode';
import * as repo from '../../storage/repo';
import type { TaskConnector } from '../../connectors/tasks/connector';
import { InternalTaskConnector } from '../../connectors/tasks/internal';
import { browserLanguage, setLanguage, t } from '../../i18n/i18n.svelte';

export type Route = 'today' | 'tasks' | 'focus' | 'settings';

/** Draft used by the task form; ids and timestamps are added on save. */
export type TaskDraft = Omit<Task, 'id' | 'createdAt' | 'done'> &
  Partial<Pick<Task, 'id' | 'createdAt' | 'done'>>;

/**
 * Single source of reactive app state. Components read fields directly and call methods;
 * persistence goes through `storage/repo` only.
 */
class AppState {
  ready = $state(false);
  demo = $state(false);
  route = $state<Route>('today');
  tasks = $state<Task[]>([]);
  taskTypes = $state<TaskType[]>([]);
  settings = $state<Settings>(undefined as unknown as Settings);
  today = $state(toDateStr(new Date()));

  calendar = $state<CalendarProvider | null>(null);
  calendarConnected = $state(false);
  events = $state<CalendarEvent[]>([]);
  error = $state<string | null>(null);

  /** Task form sheet: `null` closed, `'new'` or a task id. */
  editing = $state<string | null>(null);

  /** Called after a change that a task sync has to send (see `taskSync.svelte.ts`). */
  onTaskChange: (() => void) | null = null;
  /** Moves on when the local data is replaced, so work under way on the old data can stop. */
  epoch = 0;

  #db: Db | null = null;
  #connector: TaskConnector | null = null;

  get db(): Db {
    if (!this.#db) throw new Error('Database not ready');
    return this.#db;
  }

  /** Tasks are always stored on this device; Google Tasks syncs on top (see `taskSync.svelte.ts`). */
  get connector(): TaskConnector {
    this.#connector ??= new InternalTaskConnector(this.db);
    return this.#connector;
  }

  async init(location: Location): Promise<void> {
    this.demo = isDemoUrl(location.search);
    this.#db = await openDb(dbNameFor(this.demo));
    if (this.demo) {
      const { ensureDemoSeed } = await import('../../demo/seed');
      await ensureDemoSeed(this.#db);
    }
    await this.reload();
    this.route = routeFromHash(location.hash);
    this.ready = true;
  }

  async reload(): Promise<void> {
    this.epoch += 1;
    const db = this.db;
    const stored = await repo.loadSettings(db);
    const firstRun = !(await repo.getFlag<boolean>(db, 'started'));
    if (firstRun) {
      stored.language = browserLanguage();
      await repo.saveSettings(db, stored);
      await repo.setFlag(db, 'started', true);
    }
    this.settings = stored;
    setLanguage(stored.language);
    this.taskTypes = await repo.listTaskTypes(db);
    this.tasks = await this.connector.list();
  }

  async reloadTasks(): Promise<Task[]> {
    this.tasks = await this.connector.list();
    return $state.snapshot(this.tasks) as Task[];
  }

  navigate(route: Route): void {
    this.route = route;
    if (typeof history !== 'undefined') history.replaceState(null, '', `#/${route}`);
  }

  // ---------- Tasks ----------

  typeOf(task: Pick<Task, 'typeId'>): TaskType | undefined {
    return this.taskTypes.find((t) => t.id === task.typeId);
  }

  durationOf(task: Pick<Task, 'typeId'>): number {
    return durationFor(task.typeId, this.taskTypes, this.settings.defaultDurationMin);
  }

  async saveTask(draft: TaskDraft): Promise<Task> {
    const existing = draft.id ? this.tasks.find((t) => t.id === draft.id) : undefined;
    const task: Task = {
      done: false,
      createdAt: Date.now(),
      ...existing,
      ...draft,
      id: draft.id ?? repo.newId(),
      title: draft.title.trim(),
      description: draft.description?.trim() || undefined,
    };
    const synced = !existing || !sameFields(syncFields(existing), syncFields(task));
    if (synced) task.updatedAt = Date.now();
    await this.connector.save($state.snapshot(task) as Task);
    this.tasks = existing
      ? this.tasks.map((t) => (t.id === task.id ? task : t))
      : [...this.tasks, task];
    if (synced) this.onTaskChange?.();
    return task;
  }

  async setDone(id: string, done: boolean): Promise<void> {
    const task = this.tasks.find((t) => t.id === id);
    if (!task) return;
    await this.saveTask({ ...$state.snapshot(task), done });
  }

  /** Applies a copy-paste AI suggestion to a task (fields and optional notes) and marks it reviewed. */
  async applyReview(
    id: string,
    patch: Partial<Pick<Task, 'title' | 'typeId' | 'important' | 'urgent'>>,
    notes?: string,
  ): Promise<void> {
    const task = this.tasks.find((t) => t.id === id);
    if (!task) return;
    const current = $state.snapshot(task) as Task;
    const description = notes
      ? [current.description, notes].filter((x) => x?.trim()).join('\n\n')
      : current.description;
    await this.saveTask({ ...current, ...patch, description, reviewedAt: Date.now() });
  }

  async markReviewed(id: string): Promise<void> {
    await this.applyReview(id, {});
  }

  async deleteTask(id: string): Promise<void> {
    const task = this.tasks.find((t) => t.id === id);
    if (task?.scheduled?.eventId) await this.unbook(id);
    await this.connector.remove(id);
    this.tasks = this.tasks.filter((t) => t.id !== id);
    this.onTaskChange?.();
  }

  // ---------- Top 3 of the day ----------

  /** Replaces today's top 3. */
  async setTop(ids: readonly string[]): Promise<void> {
    const keep = ids.slice(0, MAX_TOP);
    for (const task of [...this.tasks]) {
      const wanted = keep.includes(task.id);
      if (wanted === (task.topDate === this.today)) continue;
      await this.saveTask({
        ...$state.snapshot(task),
        topDate: wanted ? this.today : undefined,
      });
    }
  }

  /** Adds or removes a task; adding a fourth one does nothing. */
  async toggleTop(id: string): Promise<void> {
    const ids = topTasks(this.tasks, this.today).map((t) => t.id);
    if (ids.includes(id)) await this.setTop(ids.filter((x) => x !== id));
    else if (ids.length < MAX_TOP) await this.setTop([...ids, id]);
  }

  /** The app can stay open overnight: a new day brings a new top 3 and new events. */
  async refreshDay(): Promise<void> {
    const today = toDateStr(new Date());
    if (this.demo || today === this.today) return;
    this.today = today;
    await this.refreshEvents();
  }

  // ---------- Settings ----------

  async updateSettings(patch: Partial<Settings>): Promise<void> {
    this.settings = { ...this.settings, ...patch };
    if (patch.language) setLanguage(patch.language);
    await repo.saveSettings(this.db, $state.snapshot(this.settings) as Settings);
  }

  /** Saves settings after in-place edits (inputs bound to `app.settings`). */
  async persistSettings(): Promise<void> {
    await this.updateSettings({});
  }

  async updateTaskTypes(types: TaskType[]): Promise<void> {
    this.taskTypes = types.map((t) => ({ ...t, durationMin: slotLength(t.durationMin) }));
    await repo.saveTaskTypes(this.db, $state.snapshot(this.taskTypes) as TaskType[]);
  }

  async wipeAll(): Promise<void> {
    this.epoch += 1;
    this.disconnectCalendar();
    await repo.wipe(this.db);
    if (this.demo) {
      const { ensureDemoSeed } = await import('../../demo/seed');
      await ensureDemoSeed(this.db);
    }
    await this.reload();
  }

  // ---------- Calendar ----------

  async connectCalendar(provider: CalendarProvider): Promise<void> {
    this.error = null;
    try {
      await provider.connect();
      this.calendar = provider;
      this.calendarConnected = true;
      await this.refreshEvents();
    } catch (e) {
      this.error = messageOf(e);
    }
  }

  /** The key for the user's calendar script, made once on this device and kept until they reset it. */
  async calendarLinkKey(): Promise<string> {
    const existing = this.settings.calendarLink?.key;
    if (existing) return existing;
    const key = newBridgeKey();
    await this.updateSettings({ calendarLink: { key } });
    return key;
  }

  /** Tries the user's calendar link; saves it only if it answers. Returns an error message or null. */
  async connectCalendarLink(link: CalendarLink): Promise<string | null> {
    const provider = new AppsScriptCalendar(link);
    try {
      await provider.connect();
    } catch (e) {
      return messageOf(e);
    }
    await this.updateSettings({ calendarLink: { key: link.key, url: link.url } });
    await this.connectCalendar(provider);
    return null;
  }

  /** At startup: reconnects the saved calendar link, if any. */
  async reconnectCalendarLink(): Promise<void> {
    const link = this.settings.calendarLink;
    if (link?.url)
      await this.connectCalendar(new AppsScriptCalendar({ url: link.url, key: link.key }));
  }

  disconnectCalendar(): void {
    // A calendar link is forgotten on this device (its key stays, so the same script can be reused).
    const link = this.settings.calendarLink;
    if (this.calendar instanceof AppsScriptCalendar && link)
      void this.updateSettings({ calendarLink: { key: link.key }, taskConnector: 'internal' });
    this.calendar?.disconnect();
    this.calendar = null;
    this.calendarConnected = false;
    this.events = [];
  }

  async refreshEvents(): Promise<void> {
    if (!this.calendar) return;
    try {
      this.events = await this.calendar.listEvents(this.today);
    } catch (e) {
      this.#handleCalendarError(e);
    }
  }

  /** Shows the error; an expired session also disconnects, so "Sync with my calendar" comes back. */
  #handleCalendarError(e: unknown): void {
    this.error = messageOf(e);
    if (e instanceof CalendarAuthError && e.code === 'expired') this.disconnectCalendar();
  }

  async book(taskId: string, slot: Interval): Promise<void> {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task || !this.calendar) return;
    this.error = null;
    try {
      const eventId = await this.calendar.createEvent(
        this.today,
        slot,
        taskSlotEvent(task, slot.end - slot.start),
      );
      await this.saveTask({
        ...$state.snapshot(task),
        scheduled: { date: this.today, start: slot.start, end: slot.end, eventId },
      });
      await this.refreshEvents();
    } catch (e) {
      this.#handleCalendarError(e);
    }
  }

  async unbook(taskId: string): Promise<void> {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task?.scheduled) return;
    this.error = null;
    try {
      if (task.scheduled.eventId && this.calendar)
        await this.calendar.deleteEvent(task.scheduled.eventId);
      const { scheduled: _scheduled, ...rest } = $state.snapshot(task) as Task;
      await this.saveTask(rest);
      await this.refreshEvents();
    } catch (e) {
      this.#handleCalendarError(e);
    }
  }

  async bookPersonal(code: string, slot: Interval): Promise<void> {
    if (!this.calendar) return;
    this.error = null;
    try {
      await this.calendar.createEvent(this.today, slot, personalSlotEvent(code));
      await this.refreshEvents();
    } catch (e) {
      this.#handleCalendarError(e);
    }
  }

  async deleteEvent(id: string): Promise<void> {
    if (!this.calendar) return;
    try {
      await this.calendar.deleteEvent(id);
      await this.refreshEvents();
    } catch (e) {
      this.#handleCalendarError(e);
    }
  }
}

export function routeFromHash(hash: string): Route {
  const r = hash.replace(/^#\/?/, '');
  return r === 'tasks' || r === 'focus' || r === 'settings' ? r : 'today';
}

function messageOf(e: unknown): string {
  if (e instanceof CalendarAuthError) return t(`calendar.error.${e.code}`);
  return e instanceof Error ? e.message : String(e);
}

export const app = new AppState();
