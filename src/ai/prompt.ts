import type { SuggestInput, Suggestion } from './types';

const MAX_TITLE = 200;
const MAX_DESCRIPTION = 500;

/**
 * Short, single-task prompt to keep token use low. Only the title, a truncated description and the
 * type names are sent; nothing else from the app (no other tasks, no calendar, no legend).
 */
export function buildPrompt(input: SuggestInput): { system: string; user: string } {
  const lang = input.language === 'fr' ? 'French' : 'English';
  const system = [
    'You help a Product Owner write clear to-do items.',
    'Return only a JSON object: {"title": string, "typeId": string, "important": boolean, "urgent": boolean}.',
    `title: a clear, actionable title starting with a verb, max 80 characters, in ${lang} unless the input is in another language.`,
    'typeId: the id of the best matching task type from the list.',
    'important: contributes to product goals or outcomes. urgent: has a deadline within about two days or blocks others.',
    'Do not invent facts that are not in the input.',
  ].join('\n');
  const types = input.types.map((t) => `${t.id}: ${t.name}`).join('\n');
  const description = (input.description ?? '').slice(0, MAX_DESCRIPTION);
  const user = [
    `Task types:\n${types}`,
    `Title: ${input.title.slice(0, MAX_TITLE)}`,
    description ? `Notes: ${description}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
  return { system, user };
}

export class SuggestionParseError extends Error {}

/** Extracts and validates the JSON suggestion from a model answer (tolerates code fences). */
export function parseSuggestion(text: string, input: SuggestInput): Suggestion {
  const match = /\{[\s\S]*\}/.exec(text);
  if (!match) throw new SuggestionParseError('The AI did not return JSON');
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(match[0]) as Record<string, unknown>;
  } catch {
    throw new SuggestionParseError('The AI returned malformed JSON');
  }
  const title =
    typeof data.title === 'string' && data.title.trim()
      ? data.title.trim().slice(0, MAX_TITLE)
      : input.title;
  const typeId =
    typeof data.typeId === 'string' && input.types.some((t) => t.id === data.typeId)
      ? data.typeId
      : undefined;
  return { title, typeId, important: data.important === true, urgent: data.urgent === true };
}
