import type { Minutes } from './types';

/**
 * Work rhythm (law of Illich: past a threshold, effort yields less). Slots start on the hour or the
 * half hour, and their length already contains the break, so the next slot can follow directly.
 */

/** Slots start and last multiples of this. */
export const SLOT_STEP = 30;
/** Longest stretch before a real break: 75 min of work + 15 min off. */
export const MAX_BLOCK = 90;

export interface WorkBlock {
  work: Minutes;
  pause: Minutes;
}

export const ceilToStep = (m: Minutes): Minutes => Math.ceil(m / SLOT_STEP) * SLOT_STEP;
export const floorToStep = (m: Minutes): Minutes => Math.floor(m / SLOT_STEP) * SLOT_STEP;

/** A valid slot length: rounded up to a multiple of 30 min, at least one step. */
export function slotLength(min: number): Minutes {
  return Number.isFinite(min) ? Math.max(SLOT_STEP, ceilToStep(min)) : SLOT_STEP;
}

/** Splits a slot into work + break blocks: 30 = 25+5, 60 = 50+10, 90 = 75+15, 180 = 2 × (75+15). */
export function workBlocks(slotMin: Minutes): WorkBlock[] {
  const blocks: WorkBlock[] = [];
  for (let left = slotLength(slotMin); left > 0; left -= MAX_BLOCK) {
    const size = Math.min(left, MAX_BLOCK);
    const pause = size / 6;
    blocks.push({ work: size - pause, pause });
  }
  return blocks;
}

/** Minutes of actual work in a slot, breaks excluded. */
export function workMinutes(slotMin: Minutes): Minutes {
  return workBlocks(slotMin).reduce((sum, b) => sum + b.work, 0);
}
