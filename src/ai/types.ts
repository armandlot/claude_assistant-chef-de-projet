import type { AiProviderId, Language, TaskType } from '../domain/types';

export interface SuggestInput {
  title: string;
  description?: string;
  types: Pick<TaskType, 'id' | 'name'>[];
  language: Language;
}

export interface Suggestion {
  title: string;
  typeId?: string;
  important: boolean;
  urgent: boolean;
}

export interface HttpRequest {
  url: string;
  init: RequestInit;
}

/** A pluggable LLM provider: builds one HTTP request and extracts the model's text answer. */
export interface AiProvider {
  id: AiProviderId;
  label: string;
  defaultModel: string;
  /** Where the user creates a key. */
  keyUrl: string;
  /** Very short step-by-step tutorial, per UI language. */
  keySteps: Record<Language, string[]>;
  /** Browser/CORS specifics worth telling the user, if any. */
  browserNote?: Record<Language, string>;
  buildRequest(
    prompt: { system: string; user: string },
    apiKey: string,
    model: string,
  ): HttpRequest;
  extractText(body: unknown): string;
}
