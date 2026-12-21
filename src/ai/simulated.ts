import type { SuggestInput, Suggestion } from './types';

const FILLER =
  /^(todo:?|to do:?|need to|needs to|i need to|i have to|have to|should|must|don'?t forget to|remember to|il faut|faut|je dois|penser à|ne pas oublier de)\s+/i;

const TYPE_RULES: [RegExp, string][] = [
  [/\b(review|check|valid|relire|vérif)/i, 'peer-check'],
  [/\b(reply|answer|send|ping|call|répondre|envoyer|appeler)\b/i, 'quick-win'],
  [/\b(workshop|team|squad|atelier|équipe)\b/i, 'team-project'],
  [/\b(prd|spec|strategy|roadmap|stratégie)\b/i, 'time-consuming'],
  [/\b(write|draft|prepare|rédiger|préparer)\b/i, 'big'],
];

const URGENT =
  /\b(asap|urgent|today|tomorrow|tonight|blocker|blocking|aujourd'hui|demain|bloquant)\b/i;
const IMPORTANT =
  /\b(customer|client|release|roadmap|sprint|stakeholder|okr|prd|security|sécurité|goal|objectif|launch|lancement)\b/i;

/**
 * Canned, local "AI" used in demo mode when no key is set. Clearly labelled as simulated in the
 * UI. Simple heuristics only; no network.
 */
export function simulatedSuggestion(input: SuggestInput): Suggestion {
  const text = `${input.title} ${input.description ?? ''}`;
  let title = input.title
    .trim()
    .replace(FILLER, '')
    .replace(/\s+/g, ' ')
    .replace(/[.!]+$/, '');
  title = title.charAt(0).toUpperCase() + title.slice(1);
  if (title.length > 80) title = `${title.slice(0, 77).trimEnd()}…`;

  const ids = new Set(input.types.map((t) => t.id));
  const typeId =
    TYPE_RULES.find(([re, id]) => re.test(text) && ids.has(id))?.[1] ??
    (ids.has('standard') ? 'standard' : input.types[0]?.id);

  return { title, typeId, important: IMPORTANT.test(text), urgent: URGENT.test(text) };
}
