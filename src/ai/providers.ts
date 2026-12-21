import type { AiProviderId } from '../domain/types';
import type { AiProvider } from './types';

const json = { 'Content-Type': 'application/json' };

export const openai: AiProvider = {
  id: 'openai',
  label: 'OpenAI',
  defaultModel: 'gpt-5-mini',
  keyUrl: 'https://platform.openai.com/api-keys',
  keySteps: {
    en: [
      'Sign in at platform.openai.com.',
      'Add a small prepaid credit and set a low monthly limit under Billing.',
      'Open API keys, click “Create new secret key”, copy it.',
      'Paste it here.',
    ],
    fr: [
      'Connectez-vous sur platform.openai.com.',
      'Ajoutez un petit crédit prépayé et un plafond mensuel bas dans Billing.',
      'Ouvrez API keys, cliquez « Create new secret key », copiez-la.',
      'Collez-la ici.',
    ],
  },
  buildRequest({ system, user }, apiKey, model) {
    const reasoning = /^(gpt-5|o\d)/.test(model) ? { reasoning_effort: 'minimal' } : {};
    return {
      url: 'https://api.openai.com/v1/chat/completions',
      init: {
        method: 'POST',
        headers: { ...json, Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          response_format: { type: 'json_object' },
          max_completion_tokens: 400,
          ...reasoning,
        }),
      },
    };
  },
  extractText(body) {
    const b = body as { choices?: { message?: { content?: string } }[] };
    return b.choices?.[0]?.message?.content ?? '';
  },
};

export const anthropic: AiProvider = {
  id: 'anthropic',
  label: 'Anthropic',
  defaultModel: 'claude-haiku-5-5',
  keyUrl: 'https://console.anthropic.com/settings/keys',
  keySteps: {
    en: [
      'Sign in at console.anthropic.com.',
      'Add a few dollars of credit under Billing and set a spend limit.',
      'Open API keys, click “Create key”, copy it.',
      'Paste it here.',
    ],
    fr: [
      'Connectez-vous sur console.anthropic.com.',
      'Ajoutez quelques dollars de crédit dans Billing et fixez une limite.',
      'Ouvrez API keys, cliquez « Create key », copiez-la.',
      'Collez-la ici.',
    ],
  },
  browserNote: {
    en: 'Anthropic requires the “anthropic-dangerous-direct-browser-access” header for calls from a web page; the app sends it. Your key stays visible to this browser only.',
    fr: 'Anthropic exige l’en-tête « anthropic-dangerous-direct-browser-access » pour les appels depuis une page web ; l’app l’envoie. Votre clé reste visible de ce seul navigateur.',
  },
  buildRequest({ system, user }, apiKey, model) {
    return {
      url: 'https://api.anthropic.com/v1/messages',
      init: {
        method: 'POST',
        headers: {
          ...json,
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model,
          max_tokens: 300,
          system,
          messages: [{ role: 'user', content: user }],
        }),
      },
    };
  },
  extractText(body) {
    const b = body as { content?: { type: string; text?: string }[] };
    return (b.content ?? [])
      .filter((c) => c.type === 'text')
      .map((c) => c.text ?? '')
      .join('');
  },
};

export const gemini: AiProvider = {
  id: 'gemini',
  label: 'Google Gemini',
  defaultModel: 'gemini-2.5-flash-lite',
  keyUrl: 'https://aistudio.google.com/apikey',
  keySteps: {
    en: [
      'Open aistudio.google.com/apikey with a Google account.',
      'Click “Create API key” (a free tier is available, with usage limits).',
      'Copy the key.',
      'Paste it here.',
    ],
    fr: [
      'Ouvrez aistudio.google.com/apikey avec un compte Google.',
      'Cliquez « Create API key » (un niveau gratuit existe, avec des limites).',
      'Copiez la clé.',
      'Collez-la ici.',
    ],
  },
  browserNote: {
    en: 'The key is sent in the “x-goog-api-key” header, never in the URL. On the free tier, Google may use prompts to improve its products.',
    fr: 'La clé est envoyée dans l’en-tête « x-goog-api-key », jamais dans l’URL. En niveau gratuit, Google peut utiliser les requêtes pour améliorer ses produits.',
  },
  buildRequest({ system, user }, apiKey, model) {
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      init: {
        method: 'POST',
        headers: { ...json, 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 300 },
        }),
      },
    };
  },
  extractText(body) {
    const b = body as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return (b.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('');
  },
};

export const mistral: AiProvider = {
  id: 'mistral',
  label: 'Mistral AI',
  defaultModel: 'mistral-small-latest',
  keyUrl: 'https://console.mistral.ai/api-keys',
  keySteps: {
    en: [
      'Sign in at console.mistral.ai.',
      'Choose a plan under Billing (an “Experiment” free plan exists).',
      'Open API keys, click “Create new key”, copy it.',
      'Paste it here.',
    ],
    fr: [
      'Connectez-vous sur console.mistral.ai.',
      'Choisissez une offre dans Billing (une offre gratuite « Experiment » existe).',
      'Ouvrez API keys, cliquez « Create new key », copiez-la.',
      'Collez-la ici.',
    ],
  },
  browserNote: {
    en: 'If your browser blocks the call (a CORS error), Mistral does not allow direct browser calls for your account; use another provider.',
    fr: 'Si votre navigateur bloque l’appel (erreur CORS), Mistral n’autorise pas les appels directs depuis le navigateur pour votre compte ; utilisez un autre fournisseur.',
  },
  buildRequest({ system, user }, apiKey, model) {
    return {
      url: 'https://api.mistral.ai/v1/chat/completions',
      init: {
        method: 'POST',
        headers: { ...json, Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          response_format: { type: 'json_object' },
          max_tokens: 300,
          temperature: 0.2,
        }),
      },
    };
  },
  extractText(body) {
    const b = body as { choices?: { message?: { content?: string } }[] };
    return b.choices?.[0]?.message?.content ?? '';
  },
};

export const AI_PROVIDERS: Record<AiProviderId, AiProvider> = {
  openai,
  anthropic,
  gemini,
  mistral,
};
export const AI_PROVIDER_LIST: AiProvider[] = [openai, anthropic, gemini, mistral];
