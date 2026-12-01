import fs from "fs"
import path from "path"
import { probotAutoReply } from "@/lib/chat/probot-reply"
import { redactForModel } from "@/lib/chat/probot-redact"
import { noToolsPrompt } from "@/lib/probot/brain/identity"
import { TRADE_RULES, tradesIn } from "@/lib/probot/trades/library"

import { configuredChatEndpoints, type ChatEndpoint } from "@/lib/probot/brain/models"

// Chat models live in lib/probot/brain/models.ts; re-exported for older imports.
export { configuredChatEndpoints, smartChatEndpoints } from "@/lib/probot/brain/models"

export interface ProbotTurn {
  sender: "visitor" | "admin"
  body: string
}

const JOB_TOPIC =
  /paver|patio|driveway|walkway|travertine|porcelain|hardscape|landscape|landscaping|xeriscape|retaining|block wall|seat wall|coping|polymeric|sealer|sealing|drainage|sprinkler|irrigation|\bdrip\b|caliche|flagstone|pool deck|artificial (?:grass|turf)|\bturf\b|desert (?:plant|landscape)|yard|lawn|\bconcrete\b|muro|adoqu|paisag|grama|c[eé]sped|jard[ií]n|jardim|irrig/i

let playbookCache: { mtimeMs: number; text: string } | null = null

function hardscapePlaybook(): string {
  const file = path.join(process.cwd(), "lib", "chat", "probot-hardscape.md")
  try {
    const stat = fs.statSync(file)
    if (playbookCache && playbookCache.mtimeMs === stat.mtimeMs) return playbookCache.text
    const text = fs.readFileSync(file, "utf8").trim()
    playbookCache = { mtimeMs: stat.mtimeMs, text }
    return text
  } catch (error) {
    console.error("ProBot playbook unreadable:", error instanceof Error ? error.message : error)
    return ""
  }
}

/** Most trades attached to one turn (each is about 2,000 characters). */
const MAX_TRADES = 2

/**
 * Trade knowledge for this turn: the trades the message is about (or, when it names none, the last
 * few messages), at most two. Hardscape and landscape come from lib/chat/probot-hardscape.md; the
 * other trades from lib/probot/trades/library.ts. Empty when the talk is not about a job.
 */
export function jobPlaybookFor(body: string, history: ProbotTurn[]): string {
  const pick = (text: string) => {
    const sections: { id: string; text: string }[] = []
    if (JOB_TOPIC.test(text)) sections.push({ id: "hardscape", text: "" })
    for (const book of tradesIn(text)) sections.push({ id: book.id, text: book.notes })
    return sections
  }
  let sections = pick(body)
  if (sections.length === 0) {
    const earlier = history.filter((turn) => turn.sender === "visitor").slice(-3).map((turn) => turn.body).join("\n")
    sections = pick(earlier)
  }
  sections = sections.slice(0, MAX_TRADES)
  if (sections.length === 0) return ""
  const hardscape = sections.some((section) => section.id === "hardscape") ? hardscapePlaybook() : ""
  // The hardscape file carries its own rules (the owner edits them there); otherwise the shared ones.
  const parts = [hardscape || TRADE_RULES, ...sections.filter((section) => section.id !== "hardscape").map((section) => section.text)]
  return parts.filter(Boolean).join("\n\n")
}

export function usesJobPlaybook(body: string, history: ProbotTurn[]): boolean {
  return jobPlaybookFor(body, history).length > 0
}

/** The same ProBot as the tool loop, without tools (lib/probot/brain/identity.ts). */
function systemPrompt(locale: string | undefined, playbook: string): string {
  return noToolsPrompt(locale, playbook)
}

export function parseModelReply(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const fenced = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
  try {
    const parsed = JSON.parse(fenced) as { reply?: unknown }
    if (typeof parsed.reply === "string" && parsed.reply.trim()) {
      return parsed.reply.trim().slice(0, 1500)
    }
  } catch {
    // The model sometimes returns plain text. Use that.
  }
  if (trimmed.startsWith("{")) return null
  return trimmed.slice(0, 1500)
}

export interface ModelToolCall {
  id: string
  name: string
  arguments: string
  extra_content?: unknown
}

export interface ChatCompletionMessage {
  role: string
  content: string | null
  tool_calls?: Array<{
    id: string
    type: "function"
    function: { name: string; arguments: string }
    /** Gemini 3: the thought signature must come back with the call, or the next turn fails (400). */
    extra_content?: unknown
  }>
  tool_call_id?: string
}

export interface ModelCompletion {
  content: string | null
  toolCalls: ModelToolCall[]
  assistantMessage: ChatCompletionMessage
}

function readToolCalls(message: { tool_calls?: unknown }): ModelToolCall[] {
  if (!Array.isArray(message.tool_calls)) return []
  const calls: ModelToolCall[] = []
  for (const call of message.tool_calls) {
    if (!call || typeof call !== "object") continue
    const row = call as { id?: unknown; function?: { name?: unknown; arguments?: unknown }; extra_content?: unknown }
    const name = typeof row.function?.name === "string" ? row.function.name : ""
    if (!name) continue
    const args = row.function?.arguments
    calls.push({
      id: typeof row.id === "string" && row.id ? row.id : `call_${calls.length}`,
      name,
      arguments: typeof args === "string" ? args : JSON.stringify(args ?? {}),
      ...(row.extra_content ? { extra_content: row.extra_content } : {}),
    })
  }
  return calls
}

export interface CompleteChatOptions {
  /** When set, request provider SSE and forward text deltas. Tool rounds still accumulate fully. */
  onToken?: (token: string) => void
}

function buildAssistantMessage(content: string | null, toolCalls: ModelToolCall[]): ChatCompletionMessage {
  return {
    role: "assistant",
    content,
    ...(toolCalls.length
      ? {
          tool_calls: toolCalls.map((call) => ({
            id: call.id,
            type: "function" as const,
            function: { name: call.name, arguments: call.arguments },
            ...(call.extra_content ? { extra_content: call.extra_content } : {}),
          })),
        }
      : {}),
  }
}

/** Gemini 3 requires a thought signature on every earlier tool call; fill a missing one. */
function forProvider(endpoint: ChatEndpoint, messages: ChatCompletionMessage[]): ChatCompletionMessage[] {
  if (!/gemini/i.test(`${endpoint.name} ${endpoint.model}`)) {
    return messages.map((message) =>
      message.tool_calls
        ? { ...message, tool_calls: message.tool_calls.map((call) => ({ id: call.id, type: call.type, function: call.function })) }
        : message
    )
  }
  return messages.map((message) =>
    message.tool_calls
      ? {
          ...message,
          tool_calls: message.tool_calls.map((call) =>
            call.extra_content ? call : { ...call, extra_content: { google: { thought_signature: "skip_thought_signature_validator" } } }
          ),
        }
      : message
  )
}

async function completeChatStream(
  endpoint: ChatEndpoint,
  messages: ChatCompletionMessage[],
  tools: Array<{ type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } }> | undefined,
  onToken: (token: string) => void,
): Promise<ModelCompletion> {
  const response = await fetch(`${endpoint.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${endpoint.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: endpoint.model,
      temperature: endpoint.temperature ?? 0.4,
      max_tokens: endpoint.maxTokens ?? (tools?.length ? 700 : 500),
      ...(endpoint.reasoningEffort ? { reasoning_effort: endpoint.reasoningEffort } : {}),
      messages: forProvider(endpoint, messages),
      stream: true,
      ...(tools?.length ? { tools, tool_choice: "auto" } : {}),
    }),
    signal: AbortSignal.timeout(endpoint.timeoutMs ?? 45000),
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => "")
    throw new Error(`${endpoint.name} ${response.status} ${detail.slice(0, 180)}`)
  }
  if (!response.body) throw new Error(`${endpoint.name} missing stream body`)

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  let content = ""
  const toolAcc = new Map<number, { id: string; name: string; arguments: string; extra_content?: unknown }>()
  let sawToolCall = false

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const parts = buffer.split("\n")
    buffer = parts.pop() ?? ""
    for (const rawLine of parts) {
      const line = rawLine.trim()
      if (!line.startsWith("data:")) continue
      const payload = line.slice(5).trim()
      if (!payload || payload === "[DONE]") continue
      let json: {
        choices?: Array<{
          delta?: {
            content?: string | null
            tool_calls?: Array<{
              index?: number
              id?: string
              function?: { name?: string; arguments?: string }
              extra_content?: unknown
            }>
          }
        }>
      }
      try {
        json = JSON.parse(payload) as typeof json
      } catch {
        continue
      }
      const delta = json.choices?.[0]?.delta
      if (!delta) continue
      if (typeof delta.content === "string" && delta.content) {
        content += delta.content
        if (!sawToolCall) onToken(delta.content)
      }
      if (Array.isArray(delta.tool_calls)) {
        sawToolCall = true
        for (const call of delta.tool_calls) {
          let index = typeof call.index === "number" ? call.index : 0
          // Gemini streams parallel calls whole, all at index 0. A new id there is a new call, not more of the
          // last one (otherwise names glue together: "get_estimates_waitingget_projects").
          const existing = toolAcc.get(index)
          if (existing && typeof call.id === "string" && call.id && existing.id && call.id !== existing.id) {
            index = Math.max(...toolAcc.keys()) + 1
          }
          const current = toolAcc.get(index) ?? { id: "", name: "", arguments: "" }
          if (typeof call.id === "string" && call.id) current.id = call.id
          if (typeof call.function?.name === "string" && call.function.name) current.name += call.function.name
          if (typeof call.function?.arguments === "string") current.arguments += call.function.arguments
          if (call.extra_content) current.extra_content = call.extra_content
          toolAcc.set(index, current)
        }
      }
    }
  }

  const toolCalls: ModelToolCall[] = [...toolAcc.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, call], index) => ({
      id: call.id || `call_${index}`,
      name: call.name,
      arguments: call.arguments || "{}",
      ...(call.extra_content ? { extra_content: call.extra_content } : {}),
    }))
    .filter((call) => call.name.length > 0)

  const finalContent = content || null
  return {
    content: finalContent,
    toolCalls,
    assistantMessage: buildAssistantMessage(finalContent, toolCalls),
  }
}

export async function completeChat(
  endpoint: ChatEndpoint,
  messages: ChatCompletionMessage[],
  tools?: Array<{ type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } }>,
  options?: CompleteChatOptions,
): Promise<ModelCompletion> {
  if (options?.onToken) {
    return completeChatStream(endpoint, messages, tools, options.onToken)
  }

  const response = await fetch(`${endpoint.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${endpoint.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: endpoint.model,
      temperature: endpoint.temperature ?? 0.4,
      max_tokens: endpoint.maxTokens ?? (tools?.length ? 700 : 500),
      ...(endpoint.reasoningEffort ? { reasoning_effort: endpoint.reasoningEffort } : {}),
      messages: forProvider(endpoint, messages),
      ...(tools?.length ? { tools, tool_choice: "auto" } : {}),
    }),
    signal: AbortSignal.timeout(Math.min(endpoint.timeoutMs ?? 20000, 20000)),
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => "")
    throw new Error(`${endpoint.name} ${response.status} ${detail.slice(0, 180)}`)
  }
  const json = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null; tool_calls?: unknown } }>
  }
  const message = json.choices?.[0]?.message
  const content = typeof message?.content === "string" ? message.content : null
  const toolCalls = message ? readToolCalls(message) : []
  return {
    content,
    toolCalls,
    assistantMessage: buildAssistantMessage(content, toolCalls),
  }
}

async function complete(endpoint: ChatEndpoint, messages: { role: string; content: string }[]): Promise<string | null> {
  const result = await completeChat(endpoint, messages)
  return result.content
}

/**
 * Answer a hub-thread message. Button phrases stay on the estimate script.
 * Anything else goes to the model, which separates general chat from construction.
 * Falls back to the short scripted line when no provider is configured or all of them fail.
 */
async function saveTrace(trace: {
  conversationId?: string
  provider: string
  model: string
  playbookAttached: boolean
  latencyMs: number
  outcome: "model" | "fallback"
}): Promise<void> {
  if (!trace.conversationId) return
  const { recordProbotTrace } = await import("@/lib/chat/probot-trace")
  await recordProbotTrace({
    conversationId: trace.conversationId,
    provider: trace.provider,
    model: trace.model,
    playbookAttached: trace.playbookAttached,
    latencyMs: trace.latencyMs,
    outcome: trace.outcome,
  })
}

export async function createProbotReply(input: {
  body: string
  locale?: string
  history: ProbotTurn[]
  conversationId?: string
}): Promise<string> {
  const scripted = probotAutoReply(input.body, input.locale)
  const fallback = probotAutoReply(" ", input.locale)
  const trimmed = input.body.trim()
  if (trimmed && scripted !== fallback) return scripted

  const configured = configuredChatEndpoints()
  if (configured.length === 0 || !trimmed) return fallback

  const safeBody = redactForModel(trimmed)
  const safeHistory = input.history.map((turn) => ({
    sender: turn.sender,
    body: redactForModel(turn.body),
  }))
  const history = safeHistory
    .map((turn) => ({
      role: turn.sender === "admin" ? "assistant" : "user",
      content: turn.body.trim(),
    }))
    .filter((turn) => turn.content.length > 0)
    .slice(-8)

  const playbook = jobPlaybookFor(safeBody, safeHistory)
  const messages = [
    { role: "system", content: systemPrompt(input.locale, playbook) },
    ...history,
    { role: "user", content: safeBody },
  ]

  const started = Date.now()
  let last: ChatEndpoint | null = null
  for (const endpoint of configured) {
    last = endpoint
    try {
      const raw = await complete(endpoint, messages)
      const reply = raw ? parseModelReply(raw) : null
      if (reply) {
        await saveTrace({
          conversationId: input.conversationId,
          provider: endpoint.name,
          model: endpoint.model,
          playbookAttached: playbook.length > 0,
          latencyMs: Date.now() - started,
          outcome: "model",
        })
        return reply
      }
    } catch (error) {
      console.error("ProBot AI provider failed:", endpoint.name, error instanceof Error ? error.message : error)
    }
  }
  if (last) {
    await saveTrace({
      conversationId: input.conversationId,
      provider: last.name,
      model: last.model,
      playbookAttached: playbook.length > 0,
      latencyMs: Date.now() - started,
      outcome: "fallback",
    })
  }
  return fallback
}
