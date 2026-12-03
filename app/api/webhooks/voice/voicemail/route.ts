import { CALL_LINES, callLang } from '@/lib/voice/call-script';
import { updateCall } from '@/lib/voice/calls';
import { twiml, twimlResponse } from '@/lib/voice/twilio';
import { forbidden, readTwilio, say, voiceUrl } from '@/lib/voice/webhook';

export const dynamic = 'force-dynamic';

/**
 * Twilio: the transfer to a person ended. If they talked, hang up. If nobody answered (or the line was
 * busy), the caller can leave a voicemail of up to 2 minutes.
 */
export async function POST(request: Request) {
  const twilio = await readTwilio(request);
  if (!twilio) return forbidden();
  const { params, url } = twilio;
  const lang = callLang(new URL(url).searchParams.get('lang'));
  const lines = CALL_LINES[lang];
  if (params.DialCallStatus === 'completed') {
    if (params.CallSid) await updateCall(params.CallSid, { status: 'ended', ended_at: new Date().toISOString() });
    return twimlResponse(twiml.hangup());
  }
  return twimlResponse(
    say(lang, lines.voicemail),
    twiml.record({
      maxLength: 120,
      playBeep: true,
      timeout: 5,
      action: voiceUrl(url, `voicemail-saved?lang=${lang}`),
    }),
    say(lang, lines.goodbye),
    twiml.hangup()
  );
}
