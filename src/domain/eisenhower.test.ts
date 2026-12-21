import { describe, expect, it } from 'vitest';
import { QUADRANT_RANK, quadrantOf } from './eisenhower';

describe('quadrantOf', () => {
  it('maps the two toggles to the four quadrants', () => {
    expect(quadrantOf(true, true)).toBe('do');
    expect(quadrantOf(true, false)).toBe('plan');
    expect(quadrantOf(false, true)).toBe('delegate');
    expect(quadrantOf(false, false)).toBe('drop');
  });

  it('ranks Do < Plan < Delegate < Drop', () => {
    expect(QUADRANT_RANK.do).toBeLessThan(QUADRANT_RANK.plan);
    expect(QUADRANT_RANK.plan).toBeLessThan(QUADRANT_RANK.delegate);
    expect(QUADRANT_RANK.delegate).toBeLessThan(QUADRANT_RANK.drop);
  });
});
