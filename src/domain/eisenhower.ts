export type Quadrant = 'do' | 'plan' | 'delegate' | 'drop';

/**
 * Eisenhower matrix:
 * - important + urgent      -> Do first
 * - important, not urgent   -> Plan
 * - urgent, not important   -> Delegate
 * - neither                 -> Drop
 */
export function quadrantOf(important: boolean, urgent: boolean): Quadrant {
  if (important) return urgent ? 'do' : 'plan';
  return urgent ? 'delegate' : 'drop';
}

/** Sort rank: lower comes first in the Today list. */
export const QUADRANT_RANK: Record<Quadrant, number> = { do: 0, plan: 1, delegate: 2, drop: 3 };
