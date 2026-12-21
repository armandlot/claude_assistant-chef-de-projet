import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Task, TaskType } from '../domain/types';

export const REAL_DB_NAME = 'po-pocket';
export const DEMO_DB_NAME = 'po-pocket-demo';

interface PoPocketDB extends DBSchema {
  tasks: { key: string; value: Task };
  taskTypes: { key: string; value: TaskType & { order: number } };
  kv: { key: string; value: unknown };
}

export type Db = IDBPDatabase<PoPocketDB>;

const VERSION = 1;

/** Opens (and migrates) the database. Each schema change adds a step below; never edit old steps. */
export function openDb(name: string): Promise<Db> {
  return openDB<PoPocketDB>(name, VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('tasks', { keyPath: 'id' });
        db.createObjectStore('taskTypes', { keyPath: 'id' });
        db.createObjectStore('kv');
      }
    },
  });
}
