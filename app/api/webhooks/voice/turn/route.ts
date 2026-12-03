import { after } from 'next/server';
import { CALL_LINES, saysGoodbye, soundsLikeEmergency, wantsHuman } from '@/lib/voice/call-script';
import { getCall, updateCall } from '@/lib/voice/calls';
import { callExpired, runCallTurn } from '@/lib/voice/conversation';
import { twiml, twimlResponse } from '@/lib/voice/twilio';
import { forbidden, listen, readTwilio, say, transferTo, voiceUrl } from '@/lib/voice/webhook';

export const dynamic = 'force-dynamic';
/** The ProBot turn runs after the response (after()), within this limit. */
export const maxDuration = 60;

/** Silent turns in a row before ProBot says goodbye. */
const MAX_SILENT = 2;

/**
 * Twilio: what the verified caller said. Answers right away with "one moment", runs ProBot in the
 * background, and sends Twilio to /answer to speak the result (Twilio waits only 15 s per webhook).
 */
export async function POST(request: Request) {
  const twilio = await readTwilio(request);
  if (!twilio) return forbidden();
  const { params, url } = twilio;
  const call = params.CallSid ? await getCall(params.CallSid) : null;
  // Only a call that passed the PIN, in this same call, gets here.
  if (!call || call.status !== 'verified' || !call.user_id) return twimlResponse(twiml.hangup());

  const lang = call.locale;
  const lines = CALL_LINES[lang];
  const turnUrl = voiceUrl(url, 'turn');
  const ended = { status: 'ended' as const, ended_at: new Date().toISOString() };

  if (callExpired(call)) {
    await updateCall(call.call_sid, ended);
    return twimlResponse(say(lang, lines.goodbye), twiml.hangup());
  }

  const text = (params.SpeechResult ?? '').trim();
  if (!text) {
    const silent = call.silent_turns + 1;
    if (silent >= MAX_SILENT) {
      await updateCall(call.call_sid, { ...ended, silent_turns: silent });
      return twimlResponse(say(lang, lines.goodbyeSilent), twiml.hangup());
    }
    await updateCall(call.call_sid, { silent_turns: silent });
    return twimlResponse(listen(lang, turnUrl, lines.didNotHear), twiml.redirect(turnUrl));
  }

  if (soundsLikeEmergency(text)) {
    await updateCall(call.call_sid, { silent_turns: 0 });
    return twimlResponse(listen(lang, turnUrl, `${lines.emergency} ${lines.anythingElse}`), twiml.redirect(turnUrl));
  }
  if (wantsHuman(text)) {
    await updateCall(call.call_sid, { status: 'transferred' });
    return transferTo(lang, url);
  }
  if (saysGoodbye(text)) {
    await updateCall(call.call_sid, ended);
    return twimlResponse(say(lang, lines.goodbye), twiml.hangup());
  }

  const turnIndex = call.transcript.length;
  await updateCall(call.call_sid, {
    silent_turns: 0,
    transcript: [...call.transcript, { sender: 'visitor', body: text.slice(0, 1000) }],
    pending: { turn: turnIndex, status: 'working', text: '', startedAt: new Date().toISOString() },
  });
  after(() => runCallTurn(call.call_sid, turnIndex, text.slice(0, 1000)));
  return twimlResponse(say(lang, lines.oneMoment), twiml.redirect(voiceUrl(url, `answer?turn=${turnIndex}`)));
}
