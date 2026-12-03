import { CALL_LINES } from '@/lib/voice/call-script';
import { getCall, updateCall } from '@/lib/voice/calls';
import { twiml, twimlResponse } from '@/lib/voice/twilio';
import { forbidden, readTwilio, say, transferTo } from '@/lib/voice/webhook';

export const dynamic = 'force-dynamic';

/** Twilio: an unknown caller's keypad choice. 0 talks to a person; anything else ends the call. */
export async function POST(request: Request) {
  const twilio = await readTwilio(request);
  if (!twilio) return forbidden();
  const { params, url } = twilio;
  const call = params.CallSid ? await getCall(params.CallSid) : null;
  const lang = call?.locale ?? 'en';
  if (params.Digits === '0') {
    if (call) await updateCall(call.call_sid, { status: 'transferred' });
    return transferTo(lang, url);
  }
  if (call) await updateCall(call.call_sid, { status: 'ended', ended_at: new Date().toISOString() });
  return twimlResponse(say(lang, CALL_LINES[lang].goodbye), twiml.hangup());
}
