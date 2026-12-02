/**
 * One plain question to one model: system text plus a user message (text, or text and images),
 * answer as text. For the one-shot skills (repair description, photo questions, plant ID, résumé
 * draft); ProBot's chat with tools and streaming lives in lib/chat/probot-ai.ts. Never throws.
 * Server only.
 */
import type { ChatEndpoint, VisionEndpoint } from './models';

export type AskContent = string | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;

export interface AskOptions {
  system: string;
  user: AskContent;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  /** Gemini only: think a little before answering (thinking models need maxTokens room for it). */
  lowThinking?: boolean;
}

export type AskResult = { ok: true; text: string } | { ok: false; error: string };

/** Ask one endpoint. `error` names the model, for logs and for trying the next endpoint. */
export async function askModel(endpoint: ChatEndpoint | VisionEndpoint, options: AskOptions): Promise<AskResult> {
  const label = `${endpoint.name}:${endpoint.model}`;
  try {
    const response = await fetch(`${endpoint.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${endpoint.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: endpoint.model,
        temperature: options.temperature,
        max_tokens: options.maxTokens,
        ...(options.lowThinking && endpoint.name === 'gemini' ? { reasoning_effort: 'low' } : {}),
        messages: [
          { role: 'system', content: options.system },
          { role: 'user', content: options.user },
        ],
      }),
      signal: AbortSignal.timeout(options.timeoutMs),
    });
    if (!response.ok) {
      return { ok: false, error: `${label} ${response.status} ${(await response.text().catch(() => '')).slice(0, 160)}` };
    }
    const json = (await response.json()) as { choices?: Array<{ message?: { content?: unknown } }> };
    const reply = json.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) return { ok: false, error: `${label} empty reply` };
    return { ok: true, text: reply };
  } catch (error) {
    return { ok: false, error: `${label} ${error instanceof Error ? error.message : 'failed'}` };
  }
}
