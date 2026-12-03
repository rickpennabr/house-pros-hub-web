import { speakableText } from '@/lib/ai/speech';
import { runProAgentTurn } from '@/lib/chat/proagent-loop';
import { CALL_LINES } from '@/lib/voice/call-script';
import { getCall, updateCall, type CallRow } from '@/lib/voice/calls';

/** A verified call lasts at most this long; then ProBot says goodbye. */
export const MAX_CALL_MINUTES = 15;
/** Turns of history sent to ProBot. */
const HISTORY_TURNS = 12;

export function callExpired(call: Pick<CallRow, 'verified_at'>, now = Date.now()): boolean {
  return !call.verified_at || now - new Date(call.verified_at).getTime() > MAX_CALL_MINUTES * 60_000;
}

/**
 * What ProBot says on the phone for a turn. Anything that would write (an estimate, an invoice, a plant,
 * a customer) stops at "open the Hub and tap Confirm": nothing is saved or sent from a phone call.
 */
export function spokenAnswer(turn: { body: string; payload: { confirm?: unknown; proAction?: unknown } | null }, lang: CallRow['locale']): string {
  const words = speakableText(turn.body, 600);
  if (turn.payload?.confirm || turn.payload?.proAction) {
    return `${words} ${CALL_LINES[lang].confirmInHub}`.trim();
  }
  return words || CALL_LINES[lang].slowAnswer;
}

/**
 * Runs one ProBot turn for a verified call (in the background, after the webhook answered "one moment")
 * and leaves the answer on the call row for the answer webhook to speak.
 */
export async function runCallTurn(callSid: string, turnIndex: number, text: string): Promise<void> {
  const call = await getCall(callSid);
  if (!call || call.status !== 'verified' || !call.user_id) return;
  const account = call.choices?.find((item) => item.userId === call.user_id);
  if (!account) return;
  let answer = CALL_LINES[call.locale].slowAnswer;
  try {
    const turn = await runProAgentTurn({
      body: text,
      history: call.transcript.slice(-HISTORY_TURNS),
      locale: call.locale,
      userId: call.user_id,
      persona: account.businessId
        ? { mode: 'business', firstName: account.firstName, businessName: account.businessName ?? undefined }
        : { mode: 'personal', firstName: account.firstName },
      spoken: true,
      isAdmin: account.isAdmin,
    });
    answer = spokenAnswer(turn, call.locale);
  } catch (error) {
    console.error('[voice] ProBot turn failed', error instanceof Error ? error.message : error);
  }
  const latest = await getCall(callSid);
  if (!latest || latest.pending?.turn !== turnIndex) return;
  await updateCall(callSid, {
    pending: { ...latest.pending, status: 'ready', text: answer },
    transcript: [...latest.transcript, { sender: 'admin', body: answer }],
  });
}
