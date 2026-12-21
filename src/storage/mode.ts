import { DEMO_DB_NAME, REAL_DB_NAME } from './db';

/** The demo runs when the URL has `?demo` (any value but `0`). */
export function isDemoUrl(search: string): boolean {
  const v = new URLSearchParams(search).get('demo');
  return v !== null && v !== '0';
}

export function dbNameFor(demo: boolean): string {
  return demo ? DEMO_DB_NAME : REAL_DB_NAME;
}
