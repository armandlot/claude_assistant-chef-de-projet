import type { Task } from '../../domain/types';

/**
 * Where tasks are stored. The built-in store is always the source of truth, so the app works
 * offline. Google Tasks is not a store but a sync on top of it (`googleTasks.ts`, decision 023).
 */
export interface TaskConnector {
  readonly id: string;
  readonly name: string;
  readonly status: 'available' | 'coming-soon';
  list(): Promise<Task[]>;
  save(task: Task): Promise<void>;
  remove(id: string): Promise<void>;
}

/** Descriptor used by the settings picker; `create` is absent for connectors not built yet. */
export interface ConnectorInfo {
  id: string;
  name: string;
  status: TaskConnector['status'];
}
