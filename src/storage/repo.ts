import { DEFAULT_SETTINGS, DEFAULT_TASK_TYPES } from '../domain/defaults';
import type { Settings, Task, TaskType } from '../domain/types';
import type { Db } from './db';

const SETTINGS_KEY = 'settings';

export function newId(): string {
  return crypto.randomUUID();
}

// ---------- Tasks ----------

export async function listTasks(db: Db): Promise<Task[]> {
  return db.getAll('tasks');
}

export async function putTask(db: Db, task: Task): Promise<void> {
  await db.put('tasks', structuredClone(task));
}

export async function deleteTask(db: Db, id: string): Promise<void> {
  await db.delete('tasks', id);
}

// ---------- Task types ----------

/** Task types in display order. Seeds the defaults on first use. */
export async function listTaskTypes(db: Db): Promise<TaskType[]> {
  const rows = await db.getAll('taskTypes');
  if (rows.length === 0 && !(await db.get('kv', 'typesSeeded'))) {
    await saveTaskTypes(db, DEFAULT_TASK_TYPES);
    await db.put('kv', true, 'typesSeeded');
    return DEFAULT_TASK_TYPES.map((t) => ({ ...t }));
  }
  return rows
    .sort((a, b) => a.order - b.order)
    .map(({ id, name, durationMin }) => ({ id, name, durationMin }));
}

export async function saveTaskTypes(db: Db, types: readonly TaskType[]): Promise<void> {
  const tx = db.transaction('taskTypes', 'readwrite');
  await tx.store.clear();
  await Promise.all(types.map((t, order) => tx.store.put({ ...t, order })));
  await tx.done;
}

// ---------- Settings ----------

export async function loadSettings(db: Db): Promise<Settings> {
  const stored = (await db.get('kv', SETTINGS_KEY)) as Partial<Settings> | undefined;
  return { ...structuredClone(DEFAULT_SETTINGS), ...stored };
}

export async function saveSettings(db: Db, settings: Settings): Promise<void> {
  await db.put('kv', structuredClone(settings), SETTINGS_KEY);
}

// ---------- Flags (small booleans/strings) ----------

export async function getFlag<T>(db: Db, key: string): Promise<T | undefined> {
  return (await db.get('kv', `flag:${key}`)) as T | undefined;
}

export async function setFlag(db: Db, key: string, value: unknown): Promise<void> {
  await db.put('kv', value, `flag:${key}`);
}

// ---------- Wipe ----------

/** "Delete all my data": empties every store of this database. */
export async function wipe(db: Db): Promise<void> {
  const tx = db.transaction(['tasks', 'taskTypes', 'kv'], 'readwrite');
  await Promise.all([
    tx.objectStore('tasks').clear(),
    tx.objectStore('taskTypes').clear(),
    tx.objectStore('kv').clear(),
  ]);
  await tx.done;
}
