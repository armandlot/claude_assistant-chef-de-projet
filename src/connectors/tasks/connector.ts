import type { Task } from '../../domain/types';

/**
 * Where tasks come from and go to. v1 ships only the built-in store; Todoist, Google Tasks or
 * Notion would implement this same interface (OAuth + REST, mapping their fields to `Task`).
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
