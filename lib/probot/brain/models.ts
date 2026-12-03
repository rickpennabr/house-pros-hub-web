/**
 * ProBot's models, in one place: which provider and model answers each kind of work (chat, smart
 * chat, vision, reading files and voice notes, speech), the API keys, and the fallback order.
 * Every ProBot skill asks here instead of keeping its own list. Server only.
 *
 * Env (all optional; defaults in parentheses):
 *  Chat:    PROBOT_AI_PROVIDER (gemini, then groq, then openai), PROBOT_AI_GEMINI_MODEL (gemini-3.5-flash-lite),
 *           PROBOT_AI_GROQ_MODEL (openai/gpt-oss-20b), PROBOT_AI_OPENAI_MODEL (gpt-4o-mini)
 *  Smart:   PROBOT_AI_SMART=off turns it off, PROBOT_AI_GEMINI_SMART_MODEL (gemini-3.5-flash),
 *           PROBOT_AI_GEMINI_BACKUP_MODEL (gemini-2.5-flash)
 *  Vision:  PROBOT_AI_VISION_MODEL (gemini-3.5-flash), PROBOT_AI_VISION_FALLBACK_MODELS
 *           (gemini-3.5-flash-lite,gemini-3.1-flash-lite), PROBOT_AI_OPENAI_VISION_MODEL (gpt-4o-mini)
 *  Reader:  PROBOT_AI_READER_MODEL (the vision model), light model gemini-3.5-flash-lite
 *  Speech:  PROBOT_TTS_MODEL (gemini-2.5-flash-preview-tts), then gemini-2.5-flash-tts
 *  Keys:    GEMINI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY, GROQ_API_KEY, OPENAI_API_KEY
 */

export type ProviderName = 'groq' | 'gemini' | 'openai';

/** An OpenAI-compatible chat endpoint (Gemini, Groq and OpenAI all speak this). */
export interface ChatEndpoint {
  name: ProviderName;
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Smart turns: warmer wording and a little thinking before answering. */
  temperature?: number;
  reasoningEffort?: 'low' | 'medium';
  maxTokens?: number;
  /** Give up on this model after this long and try the next one. */
  timeoutMs?: number;
}

/** A vision endpoint (OpenAI-compatible, image in the message). */
export interface VisionEndpoint {
  name: 'gemini' | 'openai';
  baseUrl: string;
  apiKey: string;
  model: string;
}

export const env = (key: string): string => process.env[key]?.trim() || '';

export const geminiApiKey = (): string => env('GEMINI_API_KEY') || env('GOOGLE_GENERATIVE_AI_API_KEY');
export const groqApiKey = (): string => env('GROQ_API_KEY');
export const openaiApiKey = (): string => env('OPENAI_API_KEY');

const GEMINI_OPENAI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';
const GROQ_URL = 'https://api.groq.com/openai/v1';
const OPENAI_URL = 'https://api.openai.com/v1';

/** Gemini's own API (files, audio, speech): `method` is generateContent or streamGenerateContent?alt=sse. */
export function geminiNativeUrl(model: string, method: 'generateContent' | 'streamGenerateContent?alt=sse' = 'generateContent'): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${method}`;
}

/** Default models. Change a model here (or with its env variable), not in the skill. */
export const MODELS = {
  chat: { gemini: 'gemini-3.5-flash-lite', groq: 'openai/gpt-oss-20b', openai: 'gpt-4o-mini' },
  smart: 'gemini-3.5-flash',
  backup: 'gemini-2.5-flash',
  vision: 'gemini-3.5-flash',
  /** Each free Gemini model has its own quota, so when one is rate-limited the next still answers. */
  visionFallbacks: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
  visionOpenai: 'gpt-4o-mini',
  readerLight: 'gemini-3.5-flash-lite',
  speech: ['gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'],
} as const;

const PROVIDER_ORDER: ProviderName[] = ['gemini', 'groq', 'openai'];

function chatEndpointFor(name: ProviderName): ChatEndpoint | null {
  if (name === 'groq') {
    const apiKey = groqApiKey();
    return apiKey ? { name, apiKey, baseUrl: GROQ_URL, model: env('PROBOT_AI_GROQ_MODEL') || MODELS.chat.groq } : null;
  }
  if (name === 'gemini') {
    const apiKey = geminiApiKey();
    return apiKey ? { name, apiKey, baseUrl: GEMINI_OPENAI_URL, model: env('PROBOT_AI_GEMINI_MODEL') || MODELS.chat.gemini } : null;
  }
  const apiKey = openaiApiKey();
  return apiKey ? { name, apiKey, baseUrl: OPENAI_URL, model: env('PROBOT_AI_OPENAI_MODEL') || MODELS.chat.openai } : null;
}

/** Everyday chat: the preferred provider first (PROBOT_AI_PROVIDER), then the others with a key. */
export function configuredChatEndpoints(): ChatEndpoint[] {
  const preferred = env('PROBOT_AI_PROVIDER').toLowerCase();
  const names: ProviderName[] = [];
  if (preferred === 'groq' || preferred === 'gemini' || preferred === 'openai') names.push(preferred);
  for (const name of PROVIDER_ORDER) if (!names.includes(name)) names.push(name);
  return names.flatMap((name) => {
    const endpoint = chatEndpointFor(name);
    return endpoint ? [endpoint] : [];
  });
}

/**
 * For a pro asking about their business: the full Gemini Flash with light thinking, so it reasons
 * over several results and talks naturally. Falls back to the usual list (Lite, then Groq), with a
 * second Gemini model that has its own capacity right after Lite.
 */
export function smartChatEndpoints(): ChatEndpoint[] {
  const base = configuredChatEndpoints();
  const gemini = base.find((endpoint) => endpoint.name === 'gemini');
  if (!gemini || env('PROBOT_AI_SMART') === 'off') return base;
  const smart: ChatEndpoint = {
    ...gemini,
    model: env('PROBOT_AI_GEMINI_SMART_MODEL') || MODELS.smart,
    temperature: 0.7,
    reasoningEffort: 'low',
    maxTokens: 1600,
    // When Gemini is busy the smart model can hang; move on quickly instead of waiting 45s.
    timeoutMs: 20000,
  };
  const backup: ChatEndpoint = { ...gemini, model: env('PROBOT_AI_GEMINI_BACKUP_MODEL') || MODELS.backup, timeoutMs: 25000 };
  const at = base.indexOf(gemini);
  return [smart, ...base.slice(0, at + 1), backup, ...base.slice(at + 1)];
}

/** Photos (plants, repairs): free Gemini models first, paid OpenAI last. */
export function visionEndpoints(): VisionEndpoint[] {
  const list: VisionEndpoint[] = [];
  const geminiKey = geminiApiKey();
  if (geminiKey) {
    const main = env('PROBOT_AI_VISION_MODEL') || MODELS.vision;
    const fallbacks = env('PROBOT_AI_VISION_FALLBACK_MODELS')
      ? env('PROBOT_AI_VISION_FALLBACK_MODELS').split(',').map((model) => model.trim()).filter(Boolean)
      : [...MODELS.visionFallbacks];
    for (const model of [main, ...fallbacks.filter((model) => model !== main)]) {
      list.push({ name: 'gemini', apiKey: geminiKey, baseUrl: GEMINI_OPENAI_URL, model });
    }
  }
  const openaiKey = openaiApiKey();
  if (openaiKey) {
    list.push({ name: 'openai', apiKey: openaiKey, baseUrl: OPENAI_URL, model: env('PROBOT_AI_OPENAI_VISION_MODEL') || MODELS.visionOpenai });
  }
  return list;
}

/** Reading files and voice notes (Gemini's own API): voice tries the light model first. */
export function readerModels(audio: boolean): string[] {
  const main = env('PROBOT_AI_READER_MODEL') || env('PROBOT_AI_VISION_MODEL') || MODELS.vision;
  return [...new Set(audio ? [MODELS.readerLight, main] : [main, MODELS.readerLight])];
}

/** Text to speech (Gemini). */
export function speechModels(): string[] {
  return [...new Set([env('PROBOT_TTS_MODEL') || MODELS.speech[0], MODELS.speech[1]])];
}
