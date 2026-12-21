import { describe, expect, it } from 'vitest';
import { appendDictation, dictationSupported, startDictation } from './dictation';

describe('dictation', () => {
  it('is unsupported outside a browser and fails gracefully', () => {
    expect(dictationSupported()).toBe(false);
    let error = '';
    const stop = startDictation('en', {
      onText: () => {},
      onEnd: () => {},
      onError: (c) => (error = c),
    });
    expect(error).toBe('unsupported');
    expect(() => stop()).not.toThrow();
  });

  it('appends dictated text', () => {
    expect(appendDictation('', 'call the vendor')).toBe('Call the vendor');
    expect(appendDictation('Call the vendor ', 'about pricing')).toBe(
      'Call the vendor about pricing',
    );
  });
});
