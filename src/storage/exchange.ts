import { DEFAULT_SETTINGS } from '../domain/defaults';
import type { Settings, Task, TaskType } from '../domain/types';
import type { Db } from './db';
import {
  listTaskTypes,
  listTasks,
  loadSettings,
  putTask,
  saveSettings,
  saveTaskTypes,
  TYPES_RHYTHM_KEY,
  wipe,
} from './repo';

export const EXPORT_FORMAT = 'po-pocket-export';
/** 2: slot lengths include the break (30 min steps); tasks may have a top 3 day and a feeling. */
export const EXPORT_VERSION = 2;

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  tasks: Task[];
  taskTypes: TaskType[];
  /** The AI key and the calendar link are left out: an export file is easy to share by mistake. */
  settings: Omit<Settings, 'ai' | 'calendarLink'> & {
    ai?: Omit<NonNullable<Settings['ai']>, 'apiKey'>;
  };
}

export async function exportData(db: Db, now = new Date()): Promise<ExportFile> {
  const settings = await loadSettings(db);
  const { ai, calendarLink: _calendarLink, ...rest } = settings;
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    tasks: await listTasks(db),
    taskTypes: await listTaskTypes(db),
    settings: ai ? { ...rest, ai: { provider: ai.provider, model: ai.model } } : rest,
  };
}

export class ImportError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function validTask(v: unknown): v is Task {
  return (
    isObj(v) &&
    typeof v.id === 'string' &&
    typeof v.title === 'string' &&
    typeof v.typeId === 'string' &&
    isDate(v.dueDate) &&
    (v.startDate === undefined || isDate(v.startDate)) &&
    typeof v.important === 'boolean' &&
    typeof v.urgent === 'boolean' &&
    typeof v.done === 'boolean' &&
    typeof v.createdAt === 'number' &&
    (v.topDate === undefined || isDate(v.topDate)) &&
    (v.feeling === undefined || [1, 2, 3, 4, 5].includes(v.feeling as number))
  );
}

function validType(v: unknown): v is TaskType {
  return (
    isObj(v) &&
    typeof v.id === 'string' &&
    typeof v.name === 'string' &&
    typeof v.durationMin === 'number' &&
    v.durationMin > 0
  );
}

/** Parses and validates an export file. Throws `ImportError` with a short reason. */
export function parseExport(text: string): ExportFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ImportError('not-json');
  }
  if (!isObj(data) || data.format !== EXPORT_FORMAT) throw new ImportError('wrong-format');
  if (typeof data.version !== 'number' || data.version > EXPORT_VERSION)
    throw new ImportError('newer-version');
  if (!Array.isArray(data.tasks) || !data.tasks.every(validTask))
    throw new ImportError('bad-tasks');
  if (!Array.isArray(data.taskTypes) || !data.taskTypes.every(validType))
    throw new ImportError('bad-types');
  if (!isObj(data.settings)) throw new ImportError('bad-settings');
  return data as unknown as ExportFile;
}

/**
 * Replaces all local data with the file's content. The current AI key and calendar link are kept,
 * since exports never contain them.
 */
export async function importData(db: Db, file: ExportFile): Promise<void> {
  const current = await loadSettings(db);
  const importedAi = file.settings.ai;
  const settings: Settings = {
    ...structuredClone(DEFAULT_SETTINGS),
    ...(file.settings as Partial<Settings>),
    ai: current.ai
      ? { ...current.ai, ...(importedAi?.provider === current.ai.provider ? importedAi : {}) }
      : undefined,
  };
  if (!settings.ai) delete settings.ai;
  // Syncing tasks is a choice made on each device: a file never turns it on.
  settings.taskConnector = current.taskConnector;
  delete settings.calendarLink;
  if (current.calendarLink) settings.calendarLink = current.calendarLink;
  await wipe(db);
  await saveTaskTypes(db, file.taskTypes);
  await db.put('kv', true, 'typesSeeded');
  // Version 1 files still need the one-time conversion in `listTaskTypes`.
  if (file.version >= 2) await db.put('kv', true, TYPES_RHYTHM_KEY);
  for (const t of file.tasks) await putTask(db, t);
  await saveSettings(db, settings);
}
