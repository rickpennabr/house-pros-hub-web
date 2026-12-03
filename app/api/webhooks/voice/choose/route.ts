import { CALL_LINES } from '@/lib/voice/call-script';
import { getCall, updateCall } from '@/lib/voice/calls';
import { startVerification } from '@/lib/voice/flow';
import { twiml, twimlResponse } from '@/lib/voice/twilio';
import { forbidden, readTwilio, say } from '@/lib/voice/webhook';

export const dynamic = 'force-dynamic';

/** Twilio: the caller's number is on several accounts; the digit picks one, then the PIN is asked for that one. */
export async function POST(request: Request) {
  const twilio = await readTwilio(request);
  if (!twilio) return forbidden();
  const { params, url } = twilio;
  const call = params.CallSid ? await getCall(params.CallSid) : null;
  if (!call || call.status !== 'choosing' || !call.choices?.length) return twimlResponse(twiml.hangup());

  const index = Number(params.Digits) - 1;
  const account = Number.isInteger(index) ? call.choices[index] : undefined;
  if (!account) {
    await updateCall(call.call_sid, { status: 'ended', ended_at: new Date().toISOString() });
    return twimlResponse(say(call.locale, CALL_LINES[call.locale].goodbye), twiml.hangup());
  }
  // Keep only the picked account: the PIN and everything after it are for that one.
  await updateCall(call.call_sid, { choices: [account] });
  return startVerification({ call, account, url });
}
