import { callBridge, type CalendarLink } from '../../calendar/appsScript';
import { CalendarAuthError } from '../../calendar/provider';
import type { PushOp, RemoteTask, SyncFields } from '../../domain/taskSync';

/**
 * Google Tasks through the user's own Apps Script link, the same one as the calendar. The script
 * only ever touches the list named "PO Pocket". Tasks stay stored on this device; this client
 * moves changes, and `domain/taskSync.ts` decides which.
 */

export type TasksErrorCode =
  'offline' | 'script_old' | 'service_off' | 'permission' | 'key' | 'access' | 'script' | 'partial';

export class GoogleTasksError extends Error {
  constructor(
    readonly code: TasksErrorCode,
    detail?: string,
  ) {
    super(detail ?? code);
  }
}

/** A task as the script returns it (Google Tasks API fields). */
interface ScriptTask {
  id: string;
  title?: string;
  notes?: string;
  due?: string;
  status?: string;
  updated?: string;
  deleted?: boolean;
}

export interface PushResult {
  ok: boolean;
  id?: string;
  error?: string;
}

/** Google only keeps the date part of a due date. */
export function fromScriptTask(t: ScriptTask): RemoteTask {
  return {
    id: t.id,
    title: t.title ?? '',
    notes: t.notes ?? '',
    due: t.due?.slice(0, 10) ?? '',
    done: t.status === 'completed',
    updated: Date.parse(t.updated ?? '') || 0,
    deleted: t.deleted ?? false,
  };
}

function toScriptFields(f: SyncFields) {
  return {
    title: f.title,
    notes: f.notes,
    due: f.due ? `${f.due}T00:00:00.000Z` : null,
    status: f.done ? 'completed' : 'needsAction',
  };
}

export class GoogleTasksClient {
  constructor(
    readonly link: CalendarLink,
    private readonly fetchFn?: typeof fetch,
  ) {}

  /** The whole list, finished and deleted tasks included. Creates the list on first use. */
  async pull(): Promise<{ listId: string; tasks: RemoteTask[] }> {
    const body = await this.#call<{ listId: string; tasks: ScriptTask[] }>({
      action: 'tasks.pull',
    });
    return { listId: body.listId, tasks: body.tasks.map(fromScriptTask) };
  }

  /** Applies the changes in order; one result per change. */
  async push(listId: string, ops: readonly PushOp[]): Promise<PushResult[]> {
    const body = await this.#call<{ results: PushResult[] }>({
      action: 'tasks.push',
      listId,
      ops: ops.map((o) => ({
        op: o.op,
        id: o.op === 'create' ? undefined : o.remoteId,
        task: o.op === 'delete' ? undefined : toScriptFields(o.fields),
      })),
    });
    return body.results;
  }

  async #call<T>(payload: Record<string, unknown>): Promise<T> {
    try {
      return await callBridge<T>(this.link, payload, this.fetchFn);
    } catch (e) {
      throw toTasksError(e);
    }
  }
}

function toTasksError(e: unknown): unknown {
  if (!(e instanceof CalendarAuthError)) return e;
  if (e.code === 'unreachable') return new GoogleTasksError('offline');
  if (e.code === 'link_key') return new GoogleTasksError('key');
  if (e.code === 'link_access') return new GoogleTasksError('access');
  const m = e.message;
  if (/unknown action/i.test(m)) return new GoogleTasksError('script_old');
  if (/tasks-service-off|has not been used|is disabled/i.test(m))
    return new GoogleTasksError('service_off');
  if (/permission|authori[sz]|scope/i.test(m)) return new GoogleTasksError('permission');
  return new GoogleTasksError('script', m);
}
