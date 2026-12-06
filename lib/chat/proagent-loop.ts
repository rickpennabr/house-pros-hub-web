import { PROAGENT_MAX_STEPS, siteOrigin } from '@/lib/agent/constants'
import { pagesForTools, todayIn } from '@/lib/agent/pro-tools'
import { MAX_ANSWER_LINKS, docsLinksFromBody, topicAudience, topicLinks } from '@/lib/chat/topic-actions'
import { estimateSummary } from '@/lib/chat/proagent-policy'
import { replyInventsPrice } from '@/lib/chat/probot-eval'
import { probotAutoReply } from '@/lib/chat/probot-reply'
import { isPlansRequest, PLANS_REPLY } from '@/lib/chat/plans-request'
import { memoryPrompt } from '@/lib/chat/probot-memory'
import { nextSteps } from '@/lib/chat/probot-suggestions'
import { LIMIT_COPY, UPGRADE_COPY, type ProbotLimit } from '@/lib/chat/probot-usage'
import { createPrivateVault, fillPrivate, redactWithTokens } from '@/lib/chat/probot-redact'
import {
  completeChat,
  configuredChatEndpoints,
  smartChatEndpoints,
  createProbotReply,
  parseModelReply,
  type ChatCompletionMessage,
  type ProbotTurn,
} from '@/lib/chat/probot-ai'
import { agentPrompt, personaPrompt, proPrompt, type ProAgentPersona } from '@/lib/probot/brain/prompt'
import { planTurn } from '@/lib/probot/brain/router'
import { runToolCall, type AgentStepDraft, type ToolRunState } from '@/lib/probot/brain/tools/run'
import { PRO_ACTION_KINDS, type ChatAttachment, type ChatCrmEstimateShare, type ChatCustomerCard, type ProAgentPayload, type ProAgentProCard } from '@/lib/types/chat'
import { lookablePhotos, lookAtPhotosConfigured } from '@/lib/ai/look-at-photos'

/**
 * ProBot's turn loop: plan the turn (brain/router), ask the model, run the tools it calls
 * (brain/tools/run), and finish with the reply, a Confirm card, or the no-tools fallback.
 * Prompts live in brain/prompt and brain/identity; models in brain/models.
 */
export type { AgentStepDraft, ProAgentPersona }


/** Models that just failed (timeout, 503, 429) are skipped for a few minutes. Per server instance. */
const MODEL_COOLDOWN_MS = 3 * 60_000
const coolingUntil = new Map<string, number>()
const modelKey = (endpoint: { name: string; model: string }) => `${endpoint.name}:${endpoint.model}`

function coolDown(endpoint: { name: string; model: string }) {
  coolingUntil.set(modelKey(endpoint), Date.now() + MODEL_COOLDOWN_MS)
}

/** The models to try, in order: the one that worked last first, cooling ones last (never none). */
function modelOrder<T extends { name: string; model: string }>(endpoints: T[], preferred: T): T[] {
  const now = Date.now()
  const ready = endpoints.filter((e) => (coolingUntil.get(modelKey(e)) ?? 0) <= now)
  const cooling = endpoints.filter((e) => !ready.includes(e))
  const first = ready.includes(preferred) ? [preferred] : []
  return [...first, ...ready.filter((e) => e !== preferred), ...cooling]
}


export type ProAgentProgress =
  | { type: 'status'; label: string }
  | { type: 'token'; text: string }

const TOOL_STATUS: Record<string, string> = {
  list_categories: 'listing_categories',
  search_pros: 'searching_pros',
  get_pro: 'reading_pro',
  create_estimate: 'drafting_estimate',
  get_my_places: 'reading_places',
  get_place_details: 'reading_places',
  get_place_timeline: 'reading_places',
  search_my_places: 'searching_places',
  approve_estimate: 'opening_estimate',
  get_customers: 'reading_books',
  get_customer: 'reading_books',
  get_open_invoices: 'reading_books',
  get_estimates_waiting: 'reading_books',
  get_projects: 'reading_books',
  get_maintenance_on: 'reading_schedule',
  get_day_schedule: 'reading_schedule',
  get_calendar: 'reading_schedule',
  get_job_requests: 'reading_books',
  get_document: 'reading_books',
  get_saved_prices: 'reading_books',
  get_money: 'reading_books',
  get_job_profit: 'reading_books',
  get_expenses: 'reading_books',
  get_purchase_orders: 'reading_books',
  get_tax_summary: 'reading_books',
  get_trip_costs: 'reading_books',
}

export interface ProAgentTurnResult {
  body: string
  payload: ProAgentPayload | null
  steps: AgentStepDraft[]
  outcome: 'model' | 'fallback'
  provider: string
  model: string
  playbookAttached: boolean
  latencyMs: number
}

const CONFIRM_COPY: Record<string, string> = {
  en: 'Here is the estimate request. Tap Confirm to send it. Nothing is filed until you do.',
  es: 'Esta es la solicitud de estimado. Pulsa Confirmar para enviarla. No se envía nada hasta que lo hagas.',
  pt: 'Este é o pedido de orçamento. Toque em Confirmar para enviar. Nada é enviado até você confirmar.',
}

/** A voice note with no words heard (noise, silence, a failed transcription). */
export const UNHEARD_COPY: Record<'en' | 'es' | 'pt', string> = {
  en: "Sorry, I couldn't make out that voice note. Could you say it again, a little closer to the phone, or type it?",
  es: 'Perdón, no pude entender esa nota de voz. ¿Puedes repetirla un poco más cerca del teléfono, o escribirla?',
  pt: 'Desculpe, não consegui entender essa mensagem de voz. Pode repetir um pouco mais perto do celular, ou digitar?',
}

/** A pro's request ProBot could not finish (no model answer after an action asked for more). Ask instead of guessing. */
export const CLARIFY_COPY: Record<'en' | 'es' | 'pt', string> = {
  en: "Sorry, I didn't get all of that. Could you say it again with the customer's name and the numbers (amount, quantity, day)?",
  es: 'Perdón, no entendí todo. ¿Puedes repetirlo con el nombre del cliente y los números (monto, cantidad, día)?',
  pt: 'Desculpe, não entendi tudo. Pode repetir com o nome do cliente e os números (valor, quantidade, dia)?',
}

function localeOf(locale: string | undefined): 'en' | 'es' | 'pt' {
  if (locale === 'es' || locale === 'pt') return locale
  return 'en'
}


function priceIsOnPlaceRecord(body: string, brief: string): boolean {
  if (!brief || /\bper\s+square\s+foot\b/i.test(body)) return false
  const amounts = body.match(/\$\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s*(?:dollars|usd)\b/gi) ?? []
  if (amounts.length === 0) return false
  // Compare values, not text: the reply says "$1,250.00" while tool data says 1250, "1250.00" or 125000 cents.
  const known = new Set<number>()
  for (const raw of brief.match(/\d[\d,]*(?:\.\d+)?/g) ?? []) {
    const n = Number(raw.replace(/,/g, ''))
    if (!Number.isFinite(n)) continue
    known.add(Math.round(n * 100))
    if (Number.isInteger(n)) known.add(n) // a whole number of cents: 125000 is $1,250.00
  }
  return amounts.every((amount) => {
    const value = Number(amount.replace(/[^\d.]/g, ''))
    return Number.isFinite(value) && known.has(Math.round(value * 100))
  })
}

function finish(input: {
  body: string
  pros: ProAgentProCard[]
  steps: AgentStepDraft[]
  confirm: ProAgentPayload['confirm']
  crmEstimate?: ChatCrmEstimateShare
  customerCard?: ChatCustomerCard
  endpoint: { name: string; model: string }
  playbookAttached: boolean
  started: number
  outcome: 'model' | 'fallback'
  locale: string
  fallback: string
  portalBrief?: string
}): ProAgentTurnResult {
  let body = input.body.trim()
  if (!body) body = input.confirm ? CONFIRM_COPY[input.locale] ?? CONFIRM_COPY.en : input.fallback
  if (replyInventsPrice(body) && !priceIsOnPlaceRecord(body, input.portalBrief ?? '')) {
    console.warn('[probot] reply replaced: an amount not found in the tool results', body.slice(0, 120))
    body = input.fallback
  }
  const payload: ProAgentPayload = {}
  if (input.pros.length) payload.pros = input.pros
  if (input.confirm) payload.confirm = input.confirm
  if (input.crmEstimate) payload.crmEstimate = input.crmEstimate
  if (input.customerCard) payload.customerCard = input.customerCard
  return {
    body,
    payload: payload.pros || payload.confirm || payload.crmEstimate || payload.customerCard ? payload : null,
    steps: input.steps,
    outcome: input.outcome,
    provider: input.endpoint.name,
    model: input.endpoint.model,
    playbookAttached: input.playbookAttached,
    latencyMs: Date.now() - input.started,
  }
}

/**
 * One homeowner turn, plus next-step buttons picked from the tools that ran (no AI call).
 */
export async function runProAgentTurn(
  input: Parameters<typeof runProAgentTurnInner>[0] & {
    /** The Hub admin is asking: their buttons (ProBot settings) on top of a pro's. */
    isAdmin?: boolean
  }
): Promise<ProAgentTurnResult> {
  const raw = await runProAgentTurnInner(input)
  const ran = raw.steps.filter((step) => step.status === 'ok').map((step) => step.toolName)
  const pages = pagesForTools(ran, input.locale)
  // PlantCam's "Find in database": a button that opens the landscape database already searched.
  for (const step of raw.steps) {
    if (step.toolName !== 'get_plant_in_database' || step.status !== 'ok') continue
    const args = (step.input ?? {}) as Record<string, unknown>
    const latin = typeof args.scientific_name === 'string' ? args.scientific_name.trim() : ''
    const genus = latin.split(/\s+/)[0] ?? ''
    const q = (genus.length > 2 ? genus : typeof args.name === 'string' ? args.name.trim() : '').slice(0, 80)
    const label = ({ es: 'Buscar en la base', pt: 'Buscar na base' } as Record<string, string>)[input.locale ?? ''] ?? 'Find in database'
    if (q && !pages.links.some((link) => link.label === label)) pages.links.push({ label, href: `/crm/protrades/landscape?q=${encodeURIComponent(q)}` })
  }
  let body = raw.body.trim()
  for (const line of pages.lines) {
    if (!body.toLowerCase().includes(line.replace(/\.$/, '').toLowerCase())) body = `${body}\n\n${line}`
  }
  // Action buttons for what the answer talks about (estimates, invoices, Quick FIX…), for who is asking.
  // Scripted answers (a greeting, a thank-you) and the no-model fallback get none.
  if (raw.provider !== 'script' && raw.provider !== 'none') {
    const docs = docsLinksFromBody(body, input.locale)
    body = docs.body
    const topics = topicLinks({
      question: input.body,
      reply: body,
      audience: topicAudience({ isAdmin: input.isAdmin, business: input.persona?.mode === 'business', signedIn: Boolean(input.userId) }),
      locale: input.locale,
      existing: [...pages.links, ...docs.links],
    })
    // The main action first (it is the black button); the guide last.
    const docsLinks = docs.links.filter((link) => !pages.links.some((item) => item.href === link.href))
    pages.links = [...pages.links, ...topics, ...docsLinks].slice(0, MAX_ANSWER_LINKS)
  }
  const result = pages.links.length ? { ...raw, body, payload: { ...(raw.payload ?? {}), links: pages.links } } : { ...raw, body }
  if (result.outcome !== 'model' || result.payload?.confirm || result.payload?.proAction) return result
  const suggestions = nextSteps(ran, input.locale)
  if (suggestions.length === 0) return result
  return { ...result, payload: { ...(result.payload ?? {}), suggestions } }
}

/**
 * One homeowner turn. Read tools run here. create_estimate stops the loop and waits for Confirm.
 * If every provider rejects tools, the single-shot reply is the fallback.
 */
async function runProAgentTurnInner(input: {
  body: string
  locale?: string
  history: ProbotTurn[]
  portalBrief?: string
  /** Session user id. Turns on the My Places tools. Never take this from the request body. */
  userId?: string
  /** The pro's IANA time zone, for "today" and "the 26th". Defaults to Las Vegas. */
  timeZone?: string
  onProgress?: (event: ProAgentProgress) => void
  /** The account picked at the top, so ProBot greets them by name and talks about the right side. */
  persona?: ProAgentPersona
  /** Over today's limit: a fixed answer, no AI call. */
  overLimit?: ProbotLimit
  /** Voice turn: a short spoken answer from the fast model, so speech can start sooner. */
  spoken?: boolean
  /** The plan allows the smart model (lib/billing/probot-tiers.ts). Default true. */
  smartModel?: boolean
  /** On the Free plan: the limit message also points to the paid plans. */
  upgradeHint?: boolean
  /** Photos in this chat, oldest first: ProBot may look at them again (look_at_photos). */
  chatPhotos?: ChatAttachment[]
}): Promise<ProAgentTurnResult> {
  const scripted = probotAutoReply(input.body, input.locale)
  const fallback = probotAutoReply(' ', input.locale)
  const trimmed = input.body.trim()
  const started = Date.now()
  const progress = input.onProgress
  if (trimmed && scripted !== fallback) {
    progress?.({ type: 'token', text: scripted })
    return {
      body: scripted,
      payload: null,
      steps: [],
      outcome: 'model',
      provider: 'script',
      model: 'script',
      playbookAttached: false,
      latencyMs: 0,
    }
  }

  // "Show me the plans" (the Subscribe button sends it): the plan cards, no AI call, even over the limit.
  if (trimmed && isPlansRequest(trimmed)) {
    const body = PLANS_REPLY[localeOf(input.locale)]
    progress?.({ type: 'token', text: body })
    return {
      body,
      payload: { plansCard: true },
      steps: [],
      outcome: 'model',
      provider: 'script',
      model: 'script',
      playbookAttached: false,
      latencyMs: 0,
    }
  }

  if (input.overLimit) {
    const lang = localeOf(input.locale)
    const body = input.upgradeHint ? `${LIMIT_COPY[lang][input.overLimit]}\n\n${UPGRADE_COPY[lang]}` : LIMIT_COPY[lang][input.overLimit]
    progress?.({ type: 'token', text: body })
    return {
      body,
      payload: null,
      steps: [],
      outcome: 'fallback',
      provider: 'limit',
      model: 'limit',
      playbookAttached: false,
      latencyMs: 0,
    }
  }

  // A voice note nobody could hear: ask them to say it again, never answer a guess.
  if (input.spoken && !trimmed) {
    const body = UNHEARD_COPY[localeOf(input.locale)]
    progress?.({ type: 'token', text: body })
    return {
      body,
      payload: null,
      steps: [],
      outcome: 'fallback',
      provider: 'script',
      model: 'script',
      playbookAttached: false,
      latencyMs: 0,
    }
  }

  const configured = configuredChatEndpoints()
  if (configured.length === 0 || !trimmed) {
    progress?.({ type: 'token', text: fallback })
    return {
      body: fallback,
      payload: null,
      steps: [],
      outcome: 'fallback',
      provider: 'none',
      model: 'none',
      playbookAttached: false,
      latencyMs: 0,
    }
  }

  const locale = localeOf(input.locale)
  // Phones, emails and streets never reach the AI: each becomes "[phone 1]"-style placeholder, and the
  // real value stays here for this turn (lib/chat/probot-redact.ts). Oldest turn first, so numbers are stable.
  const vault = createPrivateVault()
  const safeHistory = input.history.map((turn) => ({
    sender: turn.sender,
    body: redactWithTokens(turn.body, vault),
  }))
  const safeBody = redactWithTokens(trimmed, vault)
  // What this turn is and what ProBot may use (lib/probot/brain/router.ts).
  const plan = await planTurn({
    body: trimmed,
    safeBody,
    safeHistory,
    userId: input.userId,
    persona: input.persona,
    portalBrief: input.portalBrief,
    timeZone: input.timeZone,
    spoken: input.spoken,
    smartModel: input.smartModel,
    hasPhotos: lookablePhotos(input.chatPhotos ?? []).length > 0 && lookAtPhotosConfigured(),
  })
  const { playbook, signedIn, isPro, timeZone, tools, brief } = plan
  const origin = siteOrigin()
  const messages: ChatCompletionMessage[] = [
    {
      role: 'system',
      content: agentPrompt(input.locale, playbook, brief, signedIn, (isPro ? proPrompt(todayIn(timeZone), timeZone) + plan.recentEvents : '') + personaPrompt(input.persona, signedIn) + memoryPrompt(plan.memories), input.spoken, plan.hubHowTo),
    },
    ...safeHistory
      .map((turn) => ({
        role: turn.sender === 'admin' ? 'assistant' : 'user',
        content: turn.body.trim(),
      }))
      .filter((turn) => turn.content.length > 0)
      .slice(-plan.historyTurns),
    { role: 'user', content: safeBody },
  ]

  // What the tools gather this turn: steps, pro cards, a shared estimate, and the figures the reply may repeat.
  // Amounts the person said themselves may be repeated back ("was that $1,500 or $15?"), so their own words count too.
  const saidByThem = [...safeHistory.filter((turn) => turn.sender !== 'admin').slice(-4).map((turn) => turn.body), safeBody].join('\n')
  const state: ToolRunState = { steps: [], pros: [], grounding: `${input.portalBrief ?? ''}${plan.recentEvents}\n${saidByThem}` }
  const { steps } = state
  const toolContext = { userId: input.userId, isPro, timeZone, locale, memoryMode: plan.memoryMode, origin, photos: input.chatPhotos, vault }
  const endpoints = plan.smartModel ? smartChatEndpoints() : configured
  let lastEndpoint = endpoints[0]
  progress?.({ type: 'status', label: 'thinking' })

  try {
    for (let step = 0; step < PROAGENT_MAX_STEPS; step += 1) {
      let completion: Awaited<ReturnType<typeof completeChat>> | null = null
      let streamedText = ''
      // Start from the model that worked last step, and skip models that just failed (busy or slow),
      // so one slow model is not waited on again at every step of every turn.
      for (const endpoint of modelOrder(endpoints, lastEndpoint)) {
        try {
          streamedText = ''
          completion = await completeChat(endpoint, messages, tools, {
            onToken: progress
              ? (token) => {
                  streamedText += token
                  progress({ type: 'token', text: token })
                }
              : undefined,
          })
          lastEndpoint = endpoint
          break
        } catch (error) {
          coolDown(endpoint)
          console.error('ProBot provider failed:', endpoint.name, endpoint.model, error instanceof Error ? error.message : error)
        }
      }
      if (!completion) break

      if (completion.toolCalls.length === 0) {
        let reply = completion.content ? parseModelReply(completion.content) : null
        if (!reply && steps.some((item) => item.status === 'ok')) {
          const again = await completeChat(lastEndpoint, [
            ...messages,
            {
              role: 'user',
              content: input.spoken
                ? 'Answer my last question now, from the tool results above, in one or two short spoken sentences. No markdown and no bullets.'
                : 'Answer my last question now, from the tool results above: one short lead sentence, then a "- " bullet with a **bold** label for each item when there are two or more.',
            },
          ]).catch(() => null)
          reply = again?.content ? parseModelReply(again.content) : null
          if (reply && progress) {
            progress({ type: 'status', label: 'writing' })
            progress({ type: 'token', text: reply })
            streamedText = reply
          }
        }
        if (!reply) break
        // Placeholders the model repeated ("[phone 1]") show the pro their own detail again.
        reply = fillPrivate(reply, vault)
        // If the model wrapped JSON (or wrote a placeholder) and we streamed raw tokens, replace with the clean reply.
        if (progress && streamedText && streamedText.trim() !== reply) {
          progress({ type: 'status', label: 'writing' })
          progress({ type: 'token', text: reply })
        }
        return finish({
          body: reply,
          pros: state.pros,
          steps,
          confirm: undefined,
          crmEstimate: state.crmEstimate,
          customerCard: state.customerCard,
          endpoint: lastEndpoint,
          playbookAttached: playbook.length > 0,
          portalBrief: state.grounding,
          started,
          outcome: 'model',
          locale,
          fallback,
        })
      }

      messages.push(completion.assistantMessage)
      for (const call of completion.toolCalls) {
        if (steps.length >= PROAGENT_MAX_STEPS) break
        progress?.({ type: 'status', label: TOOL_STATUS[call.name] ?? ((PRO_ACTION_KINDS as readonly string[]).includes(call.name) ? 'reading_books' : call.name) })
        const outcome = await runToolCall(call, state, toolContext)
        if (outcome.type === 'continue') {
          messages.push({ role: 'tool', tool_call_id: call.id, content: outcome.content })
          continue
        }
        const said = completion.content ? parseModelReply(completion.content) : null
        if (outcome.type === 'estimate_confirm') {
          const body = fillPrivate(said || CONFIRM_COPY[locale], vault)
          progress?.({ type: 'token', text: body })
          return finish({
            body,
            pros: state.pros,
            steps,
            confirm: { stepId: outcome.stepId, summary: estimateSummary(outcome.data) },
            endpoint: lastEndpoint,
            playbookAttached: playbook.length > 0,
            started,
            outcome: 'model',
            locale,
            fallback,
          })
        }
        // The action's own summary (e.g. the invoice it built) when the model wrote nothing; on a voice turn it is read aloud.
        const { say, ...proAction } = outcome.action
        const firstName = (input.persona?.firstName ?? '').replace(/[^\p{L}\p{N} '-]/gu, '').trim().split(/\s+/)[0] ?? ''
        const actionSaid = say ? (firstName ? say.replace(/^([^,]+),/, `$1 ${firstName},`) : say) : ''
        const actionBody = fillPrivate(
          said || actionSaid || ({ es: 'Revisa y toca Confirmar.', pt: 'Confira e toque em Confirmar.' } as Record<string, string>)[locale] || 'Check it and tap Confirm.',
          vault
        )
        progress?.({ type: 'token', text: actionBody })
        const done = finish({
          body: actionBody,
          pros: state.pros,
          steps,
          confirm: undefined,
          customerCard: state.customerCard,
          endpoint: lastEndpoint,
          playbookAttached: playbook.length > 0,
          started,
          outcome: 'model',
          locale,
          fallback,
        })
        return { ...done, payload: { ...(done.payload ?? {}), proAction } }
      }
      progress?.({ type: 'status', label: 'thinking' })
    }
  } catch (error) {
    console.error('ProBot loop failed:', error instanceof Error ? error.message : error)
  }
  console.warn('[probot] no model answer; using the plain reply. Tools run:', steps.map((step) => `${step.toolName}:${step.status}`).join(', ') || 'none')

  // A pro's business request that stalled (an action asked for more, or a voice command got no answer):
  // ask them to say it again rather than give a general reply that may not fit.
  if (isPro && (input.spoken || steps.some((step) => step.status === 'failed'))) {
    const body = CLARIFY_COPY[locale]
    progress?.({ type: 'token', text: body })
    return {
      body,
      payload: state.pros.length ? { pros: state.pros } : null,
      steps,
      outcome: 'fallback',
      provider: lastEndpoint.name,
      model: lastEndpoint.model,
      playbookAttached: playbook.length > 0,
      latencyMs: Date.now() - started,
    }
  }

  const body = await createProbotReply({
    body: input.body,
    locale: input.locale,
    history: input.history,
  })
  return {
    body: replyInventsPrice(body) && !priceIsOnPlaceRecord(body, state.grounding) ? fallback : body,
    payload:
      state.pros.length || state.crmEstimate || state.customerCard
        ? {
            ...(state.pros.length ? { pros: state.pros } : {}),
            ...(state.crmEstimate ? { crmEstimate: state.crmEstimate } : {}),
            ...(state.customerCard ? { customerCard: state.customerCard } : {}),
          }
        : null,
    steps,
    outcome: 'fallback',
    provider: lastEndpoint.name,
    model: lastEndpoint.model,
    playbookAttached: playbook.length > 0,
    latencyMs: Date.now() - started,
  }
}
