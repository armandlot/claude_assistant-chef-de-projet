import type { Language } from '../domain/types';
import { en, type MessageKey, type Messages } from './en';
import { fr } from './fr';

const dictionaries: Record<Language, Messages> = { en, fr };

const current = $state<{ lang: Language }>({ lang: 'en' });

export function getLanguage(): Language {
  return current.lang;
}

export function setLanguage(lang: Language): void {
  current.lang = lang;
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

/** Translate a key, replacing `{name}` placeholders. Reactive inside Svelte templates. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const template = dictionaries[current.lang][key] ?? en[key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
}

/** Locale-aware short date, e.g. "Tue 23 Dec". */
export function formatDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).toLocaleDateString(current.lang, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

/** 95 -> "1 h 35", 45 -> "45 min". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

export function browserLanguage(): Language {
  const nav = typeof navigator !== 'undefined' ? navigator.language : 'en';
  return nav.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}
