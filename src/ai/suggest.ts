import type { AiSettings } from '../domain/types';
import { buildPrompt, parseSuggestion } from './prompt';
import { AI_PROVIDERS } from './providers';
import type { SuggestInput, Suggestion } from './types';

export class AiRequestError extends Error {}

/**
 * One on-demand call to the user's own provider with the user's own key.
 * There is deliberately no other code path: no default key, no proxy, no fallback.
 */
export async function suggestWithProvider(
  settings: AiSettings,
  input: SuggestInput,
  fetchFn: typeof fetch = (...args) => fetch(...args),
): Promise<Suggestion> {
  const provider = AI_PROVIDERS[settings.provider];
  if (!settings.apiKey.trim()) throw new AiRequestError('No API key set');
  const model = settings.model?.trim() || provider.defaultModel;
  const { url, init } = provider.buildRequest(buildPrompt(input), settings.apiKey.trim(), model);

  let res: Response;
  try {
    res = await fetchFn(url, init);
  } catch {
    throw new AiRequestError(
      `Could not reach ${provider.label}. You may be offline, or the browser blocked the call (CORS).`,
    );
  }
  if (!res.ok) {
    const hint =
      res.status === 401 || res.status === 403
        ? 'the key was refused'
        : res.status === 429
          ? 'rate limit or quota reached'
          : `HTTP ${res.status}`;
    throw new AiRequestError(`${provider.label}: ${hint}`);
  }
  return parseSuggestion(provider.extractText(await res.json()), input);
}
