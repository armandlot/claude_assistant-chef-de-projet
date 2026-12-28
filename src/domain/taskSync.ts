import type { DateStr, Task } from './types';

/**
 * Two-way sync between the tasks on this device and a remote list, as a pure three-way merge. For
 * each linked task we remember the values both sides last agreed on (`base`): a side that differs
 * from it is the side that changed. When in doubt, nothing is deleted.
 */

/** The fields both sides know. Type, priority, feeling and top 3 only exist on this device. */
export interface SyncFields {
  title: string;
  notes: string;
  /** Empty on the remote side when the task has no due date there. */
  due: DateStr | '';
  done: boolean;
}

export interface RemoteTask extends SyncFields {
  id: string;
  /** Epoch ms of the last remote change. */
  updated: number;
  deleted: boolean;
}

export interface SyncLink {
  remoteId: string;
  base: SyncFields;
}

/** Links by local task id. */
export type SyncLinks = Record<string, SyncLink>;

export type PushOp =
  | { op: 'create'; taskId: string; fields: SyncFields }
  | { op: 'update'; taskId: string; remoteId: string; fields: SyncFields }
  | { op: 'delete'; taskId: string; remoteId: string };

export interface SyncPlan {
  /** Remote tasks to add on this device. */
  imports: { remoteId: string; fields: SyncFields }[];
  /** Local tasks to change; only the fields that differ. */
  patches: { taskId: string; fields: Partial<SyncFields> }[];
  /** Local tasks to delete. */
  removals: string[];
  /** Changes to send. A link's base moves only once its push succeeded. */
  push: PushOp[];
  /** Links once the local changes are applied, before the push. */
  links: SyncLinks;
}

/** Google's limits; longer text stays whole on this device. */
const MAX_TITLE = 1000;
const MAX_NOTES = 8000;

const cleanTitle = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE).trim();
const cleanNotes = (s: string) => s.replace(/\r\n?/g, '\n').trim().slice(0, MAX_NOTES).trim();

export function syncFields(
  task: Pick<Task, 'title' | 'description' | 'dueDate' | 'done'>,
): SyncFields {
  return {
    title: cleanTitle(task.title),
    notes: cleanNotes(task.description ?? ''),
    due: task.dueDate,
    done: task.done,
  };
}

export function sameFields(a: SyncFields, b: SyncFields): boolean {
  return a.title === b.title && a.notes === b.notes && a.due === b.due && a.done === b.done;
}

/** Remote values, with `fallback` where the remote side says nothing (no title, no due date). */
function remoteFields(r: RemoteTask, fallback: SyncFields): SyncFields {
  return {
    title: cleanTitle(r.title) || fallback.title,
    notes: cleanNotes(r.notes),
    due: r.due || fallback.due,
    done: r.done,
  };
}

/** Merges field by field. Only when both sides changed the same field does the latest edit win. */
function merge(
  local: SyncFields,
  remote: SyncFields,
  base: SyncFields | undefined,
  remoteIsNewer: boolean,
): SyncFields {
  const pick = <K extends keyof SyncFields>(k: K): SyncFields[K] => {
    if (local[k] === remote[k]) return local[k];
    if (base && local[k] === base[k]) return remote[k];
    if (base && remote[k] === base[k]) return local[k];
    return remoteIsNewer ? remote[k] : local[k];
  };
  return { title: pick('title'), notes: pick('notes'), due: pick('due'), done: pick('done') };
}

function changes(from: SyncFields, to: SyncFields): Partial<SyncFields> {
  return {
    ...(from.title !== to.title && { title: to.title }),
    ...(from.notes !== to.notes && { notes: to.notes }),
    ...(from.due !== to.due && { due: to.due }),
    ...(from.done !== to.done && { done: to.done }),
  };
}

export function planSync(
  tasks: readonly Task[],
  remote: readonly RemoteTask[],
  links: SyncLinks,
  today: DateStr,
): SyncPlan {
  const plan: SyncPlan = { imports: [], patches: [], removals: [], push: [], links: {} };
  const remoteById = new Map(remote.map((r) => [r.id, r]));
  const localIds = new Set(tasks.map((t) => t.id));
  const claimed = new Set<string>();

  const importTask = (r: RemoteTask) => {
    const title = cleanTitle(r.title);
    // Blank lines and tasks already finished elsewhere would only add noise here.
    if (title && !r.done)
      plan.imports.push({
        remoteId: r.id,
        fields: { title, notes: cleanNotes(r.notes), due: r.due || today, done: false },
      });
  };

  // Linked tasks deleted on this device.
  for (const [taskId, link] of Object.entries(links)) {
    if (localIds.has(taskId)) continue;
    claimed.add(link.remoteId);
    const r = remoteById.get(link.remoteId);
    if (!r || r.deleted) continue;
    if (sameFields(remoteFields(r, link.base), link.base)) {
      plan.push.push({ op: 'delete', taskId, remoteId: r.id });
      plan.links[taskId] = link;
    } else importTask(r); // Changed over there since: the edit wins over the deletion.
  }

  const unlinked: Task[] = [];
  const reconcile = (task: Task, r: RemoteTask, base: SyncFields | undefined) => {
    claimed.add(r.id);
    const local = syncFields(task);
    const theirs = remoteFields(r, base ?? local);
    const merged = merge(local, theirs, base, r.updated > (task.updatedAt ?? task.createdAt));
    const patch = changes(local, merged);
    if (Object.keys(patch).length) plan.patches.push({ taskId: task.id, fields: patch });
    const settled = sameFields(merged, theirs);
    if (!settled) plan.push.push({ op: 'update', taskId: task.id, remoteId: r.id, fields: merged });
    // Until the push succeeds, the base stays what the remote side has.
    plan.links[task.id] = { remoteId: r.id, base: settled ? merged : (base ?? theirs) };
  };

  for (const task of tasks) {
    const link = links[task.id];
    if (!link) {
      unlinked.push(task);
      continue;
    }
    claimed.add(link.remoteId);
    const r = remoteById.get(link.remoteId);
    if (r && !r.deleted) reconcile(task, r, link.base);
    else if (task.done)
      continue; // Kept here as history.
    else if (r && sameFields(syncFields(task), link.base)) plan.removals.push(task.id);
    // Edited here since, or gone without a trace: never lose it, send it again.
    else plan.push.push({ op: 'create', taskId: task.id, fields: syncFields(task) });
  }

  // First sync, another device, or an answer lost on the way: pair equal titles, avoid duplicates.
  for (const task of unlinked) {
    const local = syncFields(task);
    const twin = remote.find(
      (r) =>
        !r.deleted &&
        !claimed.has(r.id) &&
        cleanTitle(r.title) === local.title &&
        ((!r.done && !task.done) || r.due === local.due),
    );
    if (twin) reconcile(task, twin, undefined);
    else if (!task.done && local.title)
      plan.push.push({ op: 'create', taskId: task.id, fields: local });
  }

  for (const r of remote) if (!r.deleted && !claimed.has(r.id)) importTask(r);
  return plan;
}
