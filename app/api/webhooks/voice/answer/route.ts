import { CALL_LINES } from '@/lib/voice/call-script';
import { getCall } from '@/lib/voice/calls';
import { twiml, twimlResponse } from '@/lib/voice/twilio';
import { forbidden, listen, readTwilio, say, voiceUrl } from '@/lib/voice/webhook';

export const dynamic = 'force-dynamic';
export const maxDuration = 20;

/** How long one request waits for ProBot before sending Twilio back here (Twilio allows 15 s). */
const WAIT_MS = 9_000;
const POLL_MS = 600;
/** Rounds of waiting (about 9 s each) before giving up on a turn. */
const MAX_ROUNDS = 4;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Twilio: speak ProBot's answer for this turn once it is ready, then listen for the next question.
 * Not ready within ~9 s: "still checking" and come back; after ~36 s, an apology.
 */
export async function POST(request: Request) {
  const twilio = await readTwilio(request);
  if (!twilio) return forbidden();
  const { params, url } = twilio;
  const query = new URL(url).searchParams;
  const turn = Number(query.get('turn'));
  const round = Number(query.get('round') ?? '0') || 0;
  const callSid = params.CallSid ?? '';

  let call = callSid ? await getCall(callSid) : null;
  if (!call || call.status !== 'verified') return twimlResponse(twiml.hangup());
  const lang = call.locale;
  const lines = CALL_LINES[lang];
  const turnUrl = voiceUrl(url, 'turn');

  const started = Date.now();
  while (Date.now() - started < WAIT_MS) {
    if (call?.pending?.turn === turn && call.pending.status === 'ready') {
      return twimlResponse(listen(lang, turnUrl, call.pending.text), twiml.redirect(turnUrl));
    }
    await sleep(POLL_MS);
    call = await getCall(callSid);
    if (!call || call.status !== 'verified') return twimlResponse(twiml.hangup());
  }

  if (round + 1 >= MAX_ROUNDS) {
    return twimlResponse(listen(lang, turnUrl, lines.slowAnswer), twiml.redirect(turnUrl));
  }
  return twimlResponse(
    round === 0 ? say(lang, lines.stillWorking) : twiml.pause(1),
    twiml.redirect(voiceUrl(url, `answer?turn=${turn}&round=${round + 1}`))
  );
}
