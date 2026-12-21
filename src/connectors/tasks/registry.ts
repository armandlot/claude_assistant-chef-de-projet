import type { ConnectorInfo } from './connector';

export const TASK_CONNECTORS: ConnectorInfo[] = [
  { id: 'internal', name: 'This device', status: 'available' },
  { id: 'todoist', name: 'Todoist', status: 'coming-soon' },
  { id: 'google-tasks', name: 'Google Tasks', status: 'coming-soon' },
  { id: 'notion', name: 'Notion', status: 'coming-soon' },
];
