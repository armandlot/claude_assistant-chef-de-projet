import { GoogleTasksClient, GoogleTasksError } from '../../connectors/tasks/googleTasks';
import { planSync, type SyncFields, type SyncLinks } from '../../domain/taskSync';
import type { Task } from '../../domain/types';
import { getFlag, setFlag } from '../../storage/repo';
import { t } from '../../i18n/i18n.svelte';
import { app } from './app.svelte';

const FLAG = 'googleTasks';
/** Changes sent per request: Apps Script runs them one by one and has a time limit. */
const BATCH = 40;

interface Saved {
  listId: string;
  links: SyncLinks;
  lastSync: number | null;
}

const EMPTY: Saved = { listId: '', links: {}, lastSync: null };

function toTask(f: Partial<SyncFields>): Partial<Task> {
  return {
    ...(f.title !== undefined && { title: f.title }),
    ...(f.notes !== undefined && { description: f.notes }),
    ...(f.due && { dueDate: f.due }),
    ...(f.done !== undefined && { done: f.done }),
  };
}

/** Keeps the tasks of this device and the user's "PO Pocket" Google Tasks list in step. */
class TaskSync {
  busy = $state(false);
  error = $state<string | null>(null);
  lastSync = $state<number | null>(null);

  readonly enabled = $derived(
    app.ready &&
      !app.demo &&
      app.settings.taskConnector === 'google-tasks' &&
      Boolean(app.settings.calendarLink?.url),
  );

  #timer: ReturnType<typeof setTimeout> | undefined;
  #again = false;
  #applying = false;

  async init(): Promise<void> {
    if (app.demo) return;
    this.lastSync = (await getFlag<Saved>(app.db, FLAG))?.lastSync ?? null;
    app.onTaskChange = () => {
      if (!this.#applying) this.#soon();
    };
    window.addEventListener('online', () => void this.sync());
    document.addEventListener('visibilitychange', () => {
      // Coming back: fetch. Leaving with unsent changes: send them now rather than in a moment.
      if (document.visibilityState === 'visible' || this.#timer) void this.sync();
    });
    void this.sync();
  }

  /** Checks that the script can reach Google Tasks, then turns the sync on. Returns an error or null. */
  async enable(): Promise<string | null> {
    try {
      await this.#client().pull();
    } catch (e) {
      return messageOf(e);
    }
    // Links from an earlier period say nothing reliable about what happened since.
    await setFlag(app.db, FLAG, EMPTY);
    await app.updateSettings({ taskConnector: 'google-tasks' });
    await this.sync();
    return null;
  }

  /** Stops syncing. Tasks stay as they are on both sides. */
  async disable(): Promise<void> {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.error = null;
    await app.updateSettings({ taskConnector: 'internal' });
  }

  async sync(): Promise<void> {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    if (!this.enabled) return;
    if (this.busy) {
      this.#again = true;
      return;
    }
    this.busy = true;
    try {
      // One tab at a time, so two open copies of the app never send the same change twice.
      if (navigator.locks) await navigator.locks.request('po-pocket-task-sync', () => this.#run());
      else await this.#run();
    } catch (e) {
      this.error = messageOf(e);
    } finally {
      this.busy = false;
    }
    if (this.#again) {
      this.#again = false;
      this.#soon();
    }
  }

  #soon(): void {
    if (!this.enabled) return;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.sync(), 1500);
  }

  #client(): GoogleTasksClient {
    const link = app.settings.calendarLink;
    if (!link?.url) throw new GoogleTasksError('access');
    return new GoogleTasksClient({ url: link.url, key: link.key });
  }

  async #run(): Promise<void> {
    // Data wiped, imported, or sync turned off while a request was under way: stop there.
    const epoch = app.epoch;
    const stale = () => app.epoch !== epoch || !this.enabled;
    const client = this.#client();

    const { listId, tasks: remote } = await client.pull();
    if (stale()) return;
    const saved = (await getFlag<Saved>(app.db, FLAG)) ?? EMPTY;
    // The stored tasks, not this tab's copy: another tab may have changed them.
    const tasks = await app.reloadTasks();
    if (stale()) return;
    // A new list means the old one was deleted: start over instead of deleting everything here.
    const known = saved.listId === listId ? saved.links : {};
    const plan = planSync(tasks, remote, known, app.today);
    const links = plan.links;

    this.#applying = true;
    try {
      for (const p of plan.patches) {
        const task = app.tasks.find((x) => x.id === p.taskId);
        if (task) await app.saveTask({ ...($state.snapshot(task) as Task), ...toTask(p.fields) });
      }
      for (const id of plan.removals) await app.deleteTask(id);
      for (const { remoteId, fields } of plan.imports) {
        const task = await app.saveTask({
          title: fields.title,
          description: fields.notes,
          dueDate: fields.due || app.today,
          typeId: app.typeOf({ typeId: 'standard' })?.id ?? app.taskTypes[0]?.id ?? 'standard',
          important: false,
          urgent: false,
        });
        links[task.id] = { remoteId, base: fields };
      }
    } finally {
      this.#applying = false;
    }
    const save = (lastSync: number | null) => setFlag(app.db, FLAG, { listId, links, lastSync });
    await save(saved.lastSync);

    let failed: string | undefined;
    for (let i = 0; i < plan.push.length; i += BATCH) {
      const ops = plan.push.slice(i, i + BATCH);
      const results = await client.push(listId, ops);
      if (stale()) return;
      for (const [k, op] of ops.entries()) {
        const r = results[k];
        if (!r?.ok) failed = r?.error ?? '?';
        else if (op.op === 'delete') delete links[op.taskId];
        else links[op.taskId] = { remoteId: r.id ?? '', base: op.fields };
      }
      await save(saved.lastSync);
    }
    if (failed) throw new GoogleTasksError('partial', failed);
    this.lastSync = Date.now();
    this.error = null;
    await save(this.lastSync);
  }
}

function messageOf(e: unknown): string {
  if (e instanceof GoogleTasksError) return t(`gtasks.error.${e.code}`, { message: e.message });
  return e instanceof Error ? e.message : String(e);
}

export const taskSync = new TaskSync();
