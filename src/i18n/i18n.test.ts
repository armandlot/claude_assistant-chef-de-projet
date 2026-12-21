import { describe, expect, it } from 'vitest';
import { en } from './en';
import { fr } from './fr';

describe('dictionaries', () => {
  it('French has the same keys as English and keeps every placeholder', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
    const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(fr[key]), key).toEqual(placeholders(en[key]));
    }
  });
});
