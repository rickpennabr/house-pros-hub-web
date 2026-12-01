import { userOwnsCrm } from '@/lib/crm/require-contractor';
import { DEFAULT_PRO_TIME_ZONE, todayIn } from '@/lib/agent/pro-tools';
import { formatBusinessEvents, loadBusinessEvents, type BusinessEvent } from '@/lib/probot/brain/events';
import { isSmallTalk } from '@/lib/chat/small-talk';
import { loadMemories } from '@/lib/chat/probot-memory';
import { jobPlaybookFor, type ProbotTurn } from '@/lib/chat/probot-ai';
import type { OpenAiTool } from '@/lib/agent/tools';
import { toolsFor } from '@/lib/probot/brain/tools/registry';
import type { ProAgentPersona } from '@/lib/probot/brain/prompt';
import { isHubHowTo } from '@/lib/probot/brain/hub-howto';

/**
 * Before ProBot answers a message: what kind of turn it is and what it may use. Small talk gets no
 * tools and a short history; a job question gets the trade playbook; a signed-in person gets their
 * places and memories; the business owner gets the books, the actions and the smart model.
 */

export interface TurnPlan {
  smallTalk: boolean;
  /** Trade knowledge for this turn (empty when none). */
  playbook: string;
  signedIn: boolean;
  /** Owns the CRM: books, actions and business prompt. */
  isPro: boolean;
  memoryMode: 'personal' | 'business';
  memories: string[];
  timeZone: string;
  tools: OpenAiTool[];
  /** The place summary to ground answers on ('' for small talk). */
  brief: string;
  /** How many past turns the model sees. */
  historyTurns: number;
  /** A how-to question about the Hub: attach the Hub Docs guide (about 2,000 tokens). */
  hubHowTo: boolean;
  /** What happened in the pro's business lately (event memory; '' for others and small talk). */
  recentEvents: string;
  /** The smart model: any real question from a signed-in person, or a job question (not small talk, not voice, plan allows it). */
  smartModel: boolean;
}

export function validTimeZone(value: string | undefined): string | null {
  if (!value) return null;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return value;
  } catch {
    return null;
  }
}

export async function planTurn(input: {
  /** The message as typed (small-talk check). */
  body: string;
  /** Redacted message and history (playbook check). */
  safeBody: string;
  safeHistory: ProbotTurn[];
  userId?: string;
  persona?: ProAgentPersona;
  portalBrief?: string;
  timeZone?: string;
  spoken?: boolean;
  /** The plan allows the smart model. Default true. */
  smartModel?: boolean;
  /** The chat has photos ProBot can look at again. */
  hasPhotos?: boolean;
}): Promise<TurnPlan> {
  // Small talk ("hi", "thanks"): no tools, no playbook, no place record, short history. A fraction of the tokens.
  const smallTalk = isSmallTalk(input.body, input.persona?.firstName);
  const playbook = smallTalk ? '' : jobPlaybookFor(input.safeBody, input.safeHistory);
  const signedIn = Boolean(input.userId);
  const lastQuestion = [...input.safeHistory].reverse().find((turn) => turn.sender === 'visitor')?.body ?? '';
  // CRM tools only for the CRM owner (crew members do not see the books), on either profile:
  // a pro on the personal side who asks "who owes me?" gets a real answer, not "no access".
  const memoryMode = input.persona?.mode === 'business' ? 'business' : 'personal';
  const [isPro, memories, events] = await Promise.all([
    !smallTalk && input.userId ? userOwnsCrm(input.userId).catch(() => false) : Promise.resolve(false),
    input.userId ? loadMemories(input.userId, memoryMode).catch(() => []) : Promise.resolve([] as string[]),
    // Loaded alongside the owner check to save a round trip; used only when they own the CRM.
    !smallTalk && input.userId ? loadBusinessEvents(input.userId) : Promise.resolve([] as BusinessEvent[]),
  ]);
  const timeZone = validTimeZone(input.timeZone) ?? DEFAULT_PRO_TIME_ZONE;
  return {
    smallTalk,
    playbook,
    signedIn,
    isPro,
    memoryMode,
    memories,
    timeZone,
    tools: smallTalk ? [] : toolsFor({ signedIn, crmOwner: isPro, hasPhotos: input.hasPhotos }),
    brief: smallTalk ? '' : input.portalBrief?.trim() ?? '',
    historyTurns: smallTalk ? 4 : 8,
    recentEvents: isPro ? formatBusinessEvents(events, todayIn(timeZone)) : '',
    hubHowTo: !smallTalk && isHubHowTo(input.body, lastQuestion),
    // The free smart model (Gemini Flash with light thinking) for every real question from a signed-in
    // person and for job questions with trade knowledge; guests' quick questions and small talk stay on
    // Lite. Each free model has its own quota, and a model that runs out is skipped for a few minutes.
    // Voice uses the quick model so the first sentence is not waiting on a thinking pass.
    smartModel: !input.spoken && input.smartModel !== false && !smallTalk && (signedIn || playbook.length > 0),
  };
}
