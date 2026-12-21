import type { Task } from '../../domain/types';
import type { Db } from '../../storage/db';
import { deleteTask, listTasks, putTask } from '../../storage/repo';
import type { TaskConnector } from './connector';

/** The built-in connector: tasks live in this browser's IndexedDB. */
export class InternalTaskConnector implements TaskConnector {
  readonly id = 'internal';
  readonly name = 'This device';
  readonly status = 'available' as const;

  constructor(private readonly db: Db) {}

  list(): Promise<Task[]> {
    return listTasks(this.db);
  }

  save(task: Task): Promise<void> {
    return putTask(this.db, task);
  }

  remove(id: string): Promise<void> {
    return deleteTask(this.db, id);
  }
}
