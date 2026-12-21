import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_TASK_TYPES } from '../domain/defaults';
import { buildPrompt, parseSuggestion } from './prompt';
import { AI_PROVIDER_LIST, anthropic, gemini } from './providers';
import { simulatedSuggestion } from './simulated';
import { AiRequestError, suggestWithProvider } from './suggest';
import type { SuggestInput } from './types';

const input: SuggestInput = {
  title: 'need to check the release notes w/ QA before friday',
  description: 'x'.repeat(2000),
  types: DEFAULT_TASK_TYPES,
  language: 'en',
};

const okResponses: Record<string, unknown> = {
  openai: {
    choices: [
      {
        message: {
          content:
            '{"title":"Review release notes with QA","typeId":"peer-check","important":true,"urgent":true}',
        },
      },
    ],
  },
  mistral: {
    choices: [
      {
        message: {
          content:
            '{"title":"Review release notes with QA","typeId":"peer-check","important":true,"urgent":true}',
        },
      },
    ],
  },
  anthropic: {
    content: [
      {
        type: 'text',
        text: '```json\n{"title":"Review release notes with QA","typeId":"peer-check","important":true,"urgent":true}\n```',
      },
    ],
  },
  gemini: {
    candidates: [
      {
        content: {
          parts: [
            {
              text: '{"title":"Review release notes with QA","typeId":"peer-check","important":true,"urgent":true}',
            },
          ],
        },
      },
    ],
  },
};

describe('prompt', () => {
  it('sends only a short, truncated input', () => {
    const p = buildPrompt(input);
    expect(p.user.length).toBeLessThan(1200);
    expect(p.user).toContain('peer-check: Needs peer check');
  });

  it('validates the type id and falls back to the user title', () => {
    expect(parseSuggestion('{"typeId":"made-up","important":"yes"}', input)).toEqual({
      title: input.title,
      typeId: undefined,
      important: false,
      urgent: false,
    });
    expect(() => parseSuggestion('Sorry, I cannot', input)).toThrow();
  });
});

describe.each(AI_PROVIDER_LIST)('$label provider', (provider) => {
  it('calls only the provider endpoint, with the user key, and parses the answer', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify(okResponses[provider.id])));
    const result = await suggestWithProvider(
      { provider: provider.id, apiKey: ' user-key ' },
      input,
      fetchFn as unknown as typeof fetch,
    );
    expect(result).toEqual({
      title: 'Review release notes with QA',
      typeId: 'peer-check',
      important: true,
      urgent: true,
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(new URL(url).protocol).toBe('https:');
    expect(JSON.stringify(init.headers)).toContain('user-key');
    expect(url).not.toContain('user-key');
  });
});

describe('provider specifics', () => {
  it('Anthropic sends the direct browser access header', () => {
    const { init } = anthropic.buildRequest({ system: 's', user: 'u' }, 'k', 'm');
    expect(
      (init.headers as Record<string, string>)['anthropic-dangerous-direct-browser-access'],
    ).toBe('true');
  });

  it('Gemini puts the key in a header, not the URL', () => {
    const { url, init } = gemini.buildRequest({ system: 's', user: 'u' }, 'secret', 'gemini-x');
    expect(url).not.toContain('secret');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('secret');
  });
});

describe('suggestWithProvider errors', () => {
  it('never calls anything without a key', async () => {
    const fetchFn = vi.fn();
    await expect(
      suggestWithProvider(
        { provider: 'openai', apiKey: '  ' },
        input,
        fetchFn as unknown as typeof fetch,
      ),
    ).rejects.toBeInstanceOf(AiRequestError);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('explains refused keys and network/CORS failures', async () => {
    const refused = vi.fn(async () => new Response('{}', { status: 401 }));
    await expect(
      suggestWithProvider(
        { provider: 'mistral', apiKey: 'k' },
        input,
        refused as unknown as typeof fetch,
      ),
    ).rejects.toThrow(/refused/);
    const blocked = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(
      suggestWithProvider(
        { provider: 'mistral', apiKey: 'k' },
        input,
        blocked as unknown as typeof fetch,
      ),
    ).rejects.toThrow(/CORS/);
  });
});

describe('simulatedSuggestion', () => {
  it('cleans the title and guesses type and priority locally', () => {
    const s = simulatedSuggestion({ ...input, description: '' });
    expect(s.title).toBe('Check the release notes w/ QA before friday');
    expect(s.typeId).toBe('peer-check');
    expect(s.important).toBe(true);
  });

  it('detects urgency words', () => {
    expect(simulatedSuggestion({ ...input, title: 'reply to legal asap' }).urgent).toBe(true);
    expect(simulatedSuggestion({ ...input, title: 'reply to legal asap' }).typeId).toBe(
      'quick-win',
    );
  });
});
