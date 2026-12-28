import { describe, expect, it } from 'vitest';
import { DEFAULT_TASK_TYPES } from './defaults';
import { slotLength, workBlocks, workMinutes } from './rhythm';

describe('work rhythm', () => {
  it('puts the break inside the slot', () => {
    expect(workBlocks(30)).toEqual([{ work: 25, pause: 5 }]);
    expect(workBlocks(60)).toEqual([{ work: 50, pause: 10 }]);
    expect(workBlocks(90)).toEqual([{ work: 75, pause: 15 }]);
  });

  it('splits long tasks into 75 min blocks with 15 min breaks', () => {
    expect(workBlocks(180)).toEqual([
      { work: 75, pause: 15 },
      { work: 75, pause: 15 },
    ]);
    expect(workBlocks(120)).toEqual([
      { work: 75, pause: 15 },
      { work: 25, pause: 5 },
    ]);
    expect(workMinutes(180)).toBe(150);
  });

  it('rounds lengths up to half hours', () => {
    expect([1, 15, 30, 45, 61].map(slotLength)).toEqual([30, 30, 30, 60, 90]);
    expect([0, -5, NaN].map(slotLength)).toEqual([30, 30, 30]);
  });

  it('ships default types that already follow the rhythm', () => {
    for (const t of DEFAULT_TASK_TYPES) expect(slotLength(t.durationMin)).toBe(t.durationMin);
  });
});
