/**
 * ProBot and job requests: the jobs the Hub sends a pro (lead_referrals) that wait for an answer
 * before they expire. get_job_requests lists them ("any new job requests?"); answer_job_request
 * PREPARES accepting or declining one. Confirm calls POST /api/crm/leads/[id], the same route as the
 * offer card: accept adds the customer to the CRM and emails them, decline frees it for another pro.
 * Before accepting, the pro (and the AI) see no name, phone, email or street: only the project, area,
 * budget, timeline and description.
 */
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OpenAiTool } from '@/lib/agent/tools';
// pro-tools lists these tools; both sides only call each other at run time.
import { sameSound, type ProToolResult } from '@/lib/agent/pro-tools';
import { listOpenLeads, type OpenLead } from '@/lib/leads/referrals';
import { redactForModel } from '@/lib/chat/probot-redact';
import type { ChatProAction } from '@/lib/types/chat';

const whenIn = (instant: string, timeZone: string) =>
  new Date(instant).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone });

/** "Paver patio · Henderson, NV 89012": how a request is named to the AI and on cards (no customer details). */
export function jobRequestLabel(lead: Pick<OpenLead, 'projectType' | 'area'>): string {
  return [lead.projectType, lead.area].filter(Boolean).join(' · ') || 'Job request';
}

/** "$5k–$10k" also as "5000.00 USD to 10000.00 USD", so ProBot may say "$5,000" (the price guard compares values). */
export function budgetInUsd(label: string): string | null {
  if (!/\$\d+k/i.test(label)) return null;
  return label.replace(/\$(\d+)k/gi, (_, n: string) => `${Number(n) * 1000}.00 USD`).replace(/\s*[–-]\s*/, ' to ');
}

/** One open request as ProBot reads it. */
export function jobRequestSummary(lead: OpenLead, timeZone: string, now = new Date()) {
  const budgetUsd = lead.budget ? budgetInUsd(lead.budget) : null;
  return {
    request: jobRequestLabel(lead),
    project: lead.projectType,
    area: lead.area,
    ...(lead.budget ? { budget: lead.budget } : {}),
    ...(budgetUsd ? { budgetUsd } : {}),
    ...(lead.timeline ? { timeline: lead.timeline } : {}),
    description: redactForModel(lead.description),
    photos: lead.photoCount,
    received: whenIn(lead.createdAt, timeZone),
    answerBy: whenIn(lead.expiresAt, timeZone),
    hoursLeft: Math.max(0, Math.floor((Date.parse(lead.expiresAt) - now.getTime()) / 3_600_000)),
  };
}

export function getJobRequestsOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'get_job_requests',
      description:
        'New job requests the Hub sent the pro that still wait for their answer (they expire): project, area, budget, timeline, description, photos, and when to answer by. The customer\x27s name and contact stay hidden until they accept. Use for "any new job requests?", "any leads?", "new work?".',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
    },
  };
}

export async function runGetJobRequests(_args: Record<string, unknown>, context: { userId: string; timeZone: string }): Promise<ProToolResult> {
  const leads = await listOpenLeads(createServiceRoleClient(), context.userId);
  return {
    data: {
      count: leads.length,
      requests: leads.map((lead) => jobRequestSummary(lead, context.timeZone)),
      ...(leads.length
        ? { note: 'Accepting adds the customer to their contacts and emails the customer that they will reach out; declining lets the Hub offer it to another pro. Offer to accept or decline (answer_job_request).' }
        : {}),
    },
    isError: false,
  };
}

export function answerJobRequestOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'answer_job_request',
      description:
        'Prepare accepting or declining a job request the Hub sent: "accept the patio one", "take it", "decline the pool job". Accept adds the customer to their contacts and emails the customer; decline sends it to another pro. The pro must tap Confirm.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['answer'],
        properties: {
          answer: { type: 'string', enum: ['accept', 'decline'] },
          which: {
            type: 'string',
            description: 'Words that pick the request when there are several: the project or the area ("patio", "Henderson"). Leave out when there is only one.',
          },
        },
      },
    },
  };
}

const STOP_WORDS = new Set(['the', 'one', 'job', 'request', 'lead', 'in', 'on', 'for', 'el', 'la', 'de', 'o', 'a', 'do', 'da', 'trabajo', 'trabalho']);

/** The open requests that fit the words the pro said (each word sounds like, or starts, a word of the request). */
export function matchJobRequests(leads: OpenLead[], which: string): OpenLead[] {
  const words = which
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
  if (words.length === 0) return leads;
  return leads.filter((lead) => {
    const pool = `${lead.projectType} ${lead.area} ${lead.description}`
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
    return words.every((word) => pool.some((real) => real.startsWith(word) || sameSound(word, real)));
  });
}

/** Lines a Confirm card keeps (lib/chat/proagent-policy.ts trims to this). */
const CARD_LINES = 5;

/** The Confirm card. The description is on the card only (the pro saw it on the offer); never in what the AI reads back. */
export function jobRequestCard(lead: OpenLead, answer: 'accept' | 'decline', timeZone: string): ChatProAction {
  const label = jobRequestLabel(lead);
  const description = lead.description.trim();
  const snippet = description.length > 90 ? `${description.slice(0, 87).trimEnd()}…` : description;
  const accept = answer === 'accept';
  return {
    kind: 'answer_job_request',
    title: accept ? 'Accept this job request?' : 'Decline this job request?',
    lines: [
      label,
      [lead.budget, lead.timeline].filter(Boolean).join(' · '),
      snippet,
      accept ? 'Adds the customer to your contacts and emails them that you will reach out.' : 'The Hub offers it to another pro.',
      `Answer by ${whenIn(lead.expiresAt, timeZone)}`,
    ]
      .filter(Boolean)
      .slice(0, CARD_LINES),
    url: `/api/crm/leads/${lead.referralId}`,
    body: { action: answer },
    ...(accept ? { openUrl: '/crm/customers' } : {}),
    say: accept
      ? `Here's the ${label} request. Tap Confirm to accept it; the customer is added to your contacts and gets an email that you'll reach out.`
      : `Here's the ${label} request. Tap Confirm to decline it, and the Hub will offer it to another pro.`,
  };
}

export async function prepareAnswerJobRequest(
  args: Record<string, unknown>,
  context: { userId: string; timeZone: string }
): Promise<{ action: ChatProAction } | { error: string }> {
  const answer = args.answer === 'accept' || args.answer === 'decline' ? args.answer : null;
  if (!answer) return { error: 'Ask whether they want to accept or decline it.' };
  const leads = await listOpenLeads(createServiceRoleClient(), context.userId);
  if (leads.length === 0) return { error: 'No job requests are waiting for an answer (none came in, or they already answered or it expired). Tell them.' };
  const which = typeof args.which === 'string' ? args.which.trim().slice(0, 80) : '';
  const found = matchJobRequests(leads, which);
  const names = (list: OpenLead[]) => list.slice(0, 5).map(jobRequestLabel).join('; ');
  if (found.length === 0) return { error: `No open job request matches "${which}". The open ones: ${names(leads)}. Ask which one.` };
  if (found.length > 1) return { error: `There are ${found.length} open job requests: ${names(found)}. Ask which one.` };
  return { action: jobRequestCard(found[0], answer, context.timeZone) };
}
