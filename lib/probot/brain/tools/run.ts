import { randomUUID } from 'crypto';
import { prosFromToolData, runDirectoryTool } from '@/lib/agent/tools';
import { isPlaceTool, runPlaceTool } from '@/lib/agent/place-tools';
import { isProTool, runProTool } from '@/lib/agent/pro-tools';
import { isProActionTool, prepareProAction } from '@/lib/agent/pro-actions';
import { isMemoryTool, runMemoryTool } from '@/lib/chat/probot-memory';
import { isVisionTool, runVisionTool } from '@/lib/probot/brain/tools/vision';
import { estimateSchema } from '@/lib/schemas/estimate';
import { directoryToolInput, normalizeEstimateArgs, publicProCard, toolNeedsHomeownerConfirm } from '@/lib/chat/proagent-policy';
import { fillPrivateArgs, type PrivateVault } from '@/lib/chat/probot-redact';
import type { ChatAttachment, ChatCrmEstimateShare, ChatCustomerCard, ProAgentProCard } from '@/lib/types/chat';

/**
 * Runs one tool call the model made and records it. Read tools run right away and their result
 * goes back to the model; create_estimate and the pro actions stop the turn with a Confirm card.
 * Private data (places, books, memories) is never written to the step log, only the outcome.
 */

export interface AgentStepDraft {
  id: string;
  toolName: string;
  status: 'ok' | 'needs_confirm' | 'failed' | 'fallback';
  latencyMs: number;
  input: unknown;
  output: unknown;
}

/** What the turn has gathered so far. Tools add to it. */
export interface ToolRunState {
  steps: AgentStepDraft[];
  pros: ProAgentProCard[];
  crmEstimate?: ChatCrmEstimateShare;
  /** Contact details get_customer found, shown to the pro under the reply (never to the model). */
  customerCard?: ChatCustomerCard;
  /** Figures the reply may repeat (place summary plus what place and books tools returned). */
  grounding: string;
}

export interface ToolRunContext {
  userId?: string;
  /** Owns the CRM. Books and actions answer only for them. */
  isPro: boolean;
  timeZone: string;
  locale: 'en' | 'es' | 'pt';
  memoryMode: 'personal' | 'business';
  origin: string;
  /** Photos in this chat (look_at_photos), oldest first. */
  photos?: ChatAttachment[];
  /** The real phones, emails and streets behind "[phone 1]"-style placeholders this turn. */
  vault?: PrivateVault;
}

type PreparedAction = Extract<Awaited<ReturnType<typeof prepareProAction>>, { action: unknown }>['action'];

export type ToolRunOutcome =
  /** The result goes back to the model; the loop continues. */
  | { type: 'continue'; content: string }
  /** A complete estimate request: stop and show the Confirm card. */
  | { type: 'estimate_confirm'; stepId: string; data: Record<string, unknown> }
  /** A pro action is ready: stop and show its Confirm card. */
  | { type: 'action_confirm'; action: PreparedAction };

export function parseToolArgs(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    return {};
  }
  return {};
}

function issueFields(issues: { path: PropertyKey[] }[]): string[] {
  return issues.map((issue) => issue.path.map(String).filter(Boolean).join('.')).filter(Boolean).slice(0, 12);
}

/** Up to three pro cards from directory results, no repeats. */
function rememberPros(found: ProAgentProCard[], data: unknown, locale: string): ProAgentProCard[] {
  const next = [...found];
  for (const pro of prosFromToolData(data)) {
    const card = publicProCard(pro, locale);
    if (!next.some((item) => item.id === card.id)) next.push(card);
  }
  return next.slice(0, 3);
}

export async function runToolCall(
  call: { name: string; arguments: string },
  state: ToolRunState,
  context: ToolRunContext,
): Promise<ToolRunOutcome> {
  const args = parseToolArgs(call.arguments);
  const started = Date.now();
  const step = (status: AgentStepDraft['status'], input: unknown, output: unknown, id: string = randomUUID()) =>
    state.steps.push({ id, toolName: call.name, status, latencyMs: Date.now() - started, input, output });

  // Estimate request: only when every required field came from the homeowner.
  if (toolNeedsHomeownerConfirm(call.name)) {
    const parsed = estimateSchema.safeParse(normalizeEstimateArgs(args));
    if (!parsed.success) {
      const fields = issueFields(parsed.error.issues);
      step('failed', { fields }, { error: 'missing fields' });
      return { type: 'continue', content: JSON.stringify({ error: 'Ask the homeowner for the missing fields. Do not invent them. Nothing was filed.', fields }) };
    }
    const stepId = randomUUID();
    step('needs_confirm', parsed.data, null, stepId);
    return { type: 'estimate_confirm', stepId, data: parsed.data as unknown as Record<string, unknown> };
  }

  if (isMemoryTool(call.name)) {
    const result = context.userId
      ? await runMemoryTool(call.name, args, { userId: context.userId, mode: context.memoryMode })
      : { data: { error: 'Sign in to save facts.' }, isError: true };
    // The fact itself is private; the step log keeps only the outcome.
    step(result.isError ? 'failed' : 'ok', {}, { ok: !result.isError });
    return { type: 'continue', content: JSON.stringify(result.data) };
  }

  if (isProActionTool(call.name)) {
    // The pro's own card gets the real phone, email or street they said; the step log keeps the placeholders.
    const realArgs = context.vault ? fillPrivateArgs(args, context.vault) : args;
    const prepared = context.isPro && context.userId
      ? await prepareProAction(call.name, realArgs, { userId: context.userId, timeZone: context.timeZone, locale: context.locale })
      : { error: 'Only the CRM owner can do this.' };
    if ('error' in prepared) {
      step('failed', args, { error: prepared.error });
      return { type: 'continue', content: JSON.stringify({ error: prepared.error }) };
    }
    step('needs_confirm', args, null);
    return { type: 'action_confirm', action: prepared.action };
  }

  if (isProTool(call.name)) {
    const result = context.isPro && context.userId
      ? await runProTool(call.name, args, { userId: context.userId, timeZone: context.timeZone })
      : { data: { error: 'Only the CRM owner can read this.' }, isError: true };
    const output = JSON.stringify(result.data).slice(0, 6000);
    // Amounts in the result are allowed in the reply (price guard).
    if (!result.isError) state.grounding += `\n${output}`;
    if (result.customerCard) state.customerCard = result.customerCard;
    // Business data is private; the step log keeps only arguments and outcome.
    step(result.isError ? 'failed' : 'ok', args, { ok: !result.isError });
    return { type: 'continue', content: output };
  }

  if (isPlaceTool(call.name)) {
    const place = context.userId
      ? await runPlaceTool(call.name, args, { userId: context.userId, locale: context.locale })
      : { data: { error: 'Sign in to read places.' }, isError: true };
    const output = JSON.stringify(place?.data ?? { error: 'Unknown tool' }).slice(0, 6000);
    const shared = place && 'crmEstimate' in place ? place.crmEstimate : undefined;
    if (shared) state.crmEstimate = shared;
    if (place && !place.isError) state.grounding += `\n${output}`;
    // Place data is private; the step log keeps only arguments and outcome.
    step(place?.isError ? 'failed' : 'ok', args, shared ? { estimateId: shared.estimateId, card: true } : { ok: !place?.isError });
    return { type: 'continue', content: output };
  }

  if (isVisionTool(call.name)) {
    const result = await runVisionTool(call.name, args, { photos: context.photos ?? [], locale: context.locale });
    // What the photos show is not a figure the reply may repeat (the price guard stays as it was).
    step(result.isError ? 'failed' : 'ok', { which: args.which ?? 'all' }, { ok: !result.isError });
    return { type: 'continue', content: JSON.stringify(result.data) };
  }

  const directory = await runDirectoryTool(call.name, args, context.origin);
  if (!directory) {
    step('failed', directoryToolInput(call.name, args), { error: 'unknown tool' });
    return { type: 'continue', content: JSON.stringify({ error: 'Unknown tool' }) };
  }
  state.pros = rememberPros(state.pros, directory.data, context.locale);
  const cards = prosFromToolData(directory.data).slice(0, 3).map((pro) => publicProCard(pro, context.locale));
  step(directory.isError ? 'failed' : 'ok', directoryToolInput(call.name, args), cards.length ? { pros: cards } : { ok: !directory.isError });
  return { type: 'continue', content: JSON.stringify(directory.data).slice(0, 6000) };
}
