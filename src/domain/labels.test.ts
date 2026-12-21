import { describe, expect, it } from 'vitest';
import { legendMeaning, personalSlotEvent, taskSlotEvent } from './labels';

const legend = [
  { code: 'P1', meaning: 'Padel with Sam' },
  { code: 'R', meaning: 'Running' },
];

describe('coded labels', () => {
  it('puts only the code and neutral wording in personal events', () => {
    const draft = personalSlotEvent('P1');
    expect(draft.summary).toBe('Busy · P1');
    const payload = JSON.stringify(draft);
    for (const entry of legend) expect(payload).not.toContain(entry.meaning);
    expect(payload.toLowerCase()).not.toContain('padel');
  });

  it('never leaks an over-long or empty code', () => {
    expect(personalSlotEvent('   ').summary).toBe('Busy · P');
    expect(personalSlotEvent('X'.repeat(40)).summary.length).toBeLessThan(25);
  });

  it('resolves the meaning locally, case-insensitively', () => {
    expect(legendMeaning(legend, 'p1')).toBe('Padel with Sam');
    expect(legendMeaning(legend, 'Z')).toBeUndefined();
  });

  it('uses the task title, not its description, for work slots', () => {
    expect(taskSlotEvent({ title: 'Write release notes' }).summary).toBe(
      'Focus: Write release notes',
    );
  });
});
