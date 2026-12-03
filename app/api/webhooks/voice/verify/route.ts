import { after } from 'next/server';
import { CALL_LINES } from '@/lib/voice/call-script';
import { alertFailedPhoneCheck, getCall, getPhoneAccess, otherLiveCall, recordRightPin, recordWrongPin, updateCall } from '@/lib/voice/calls';
import { MAX_PIN_ATTEMPTS, accessBlocked, pinMatches } from '@/lib/voice/phone-pin';
import { twiml, twimlResponse } from '@/lib/voice/twilio';
import { askDigits, forbidden, listen, readTwilio, say, transferTo, voiceUrl } from '@/lib/voice/webhook';

export const dynamic = 'force-dynamic';

/**
 * Twilio: the PIN typed on the keypad. Right: the caller is in and ProBot listens. Wrong: try again, up
 * to 3 times; then the polite security message, an alert to the account owner, and a transfer to a person.
 */
export async function POST(request: Request) {
  const twilio = await readTwilio(request);
  if (!twilio) return forbidden();
  const { params, url } = twilio;
  const call = params.CallSid ? await getCall(params.CallSid) : null;
  if (!call || call.status !== 'verifying' || !call.user_id) return twimlResponse(twiml.hangup());

  const lang = call.locale;
  const lines = CALL_LINES[lang];
  const account = call.choices?.find((item) => item.userId === call.user_id);
  const access = await getPhoneAccess(call.user_id);
  if (!account || accessBlocked(access)) {
    await updateCall(call.call_sid, { status: 'failed' });
    return transferTo(lang, url, lines.securityFail);
  }

  const typed = (params.Digits ?? '').replace(/\D/g, '');
  if (await pinMatches(typed, { hash: access!.pin_hash, salt: access!.pin_salt })) {
    await recordRightPin(call.user_id);
    if (await otherLiveCall(call.user_id, call.call_sid)) {
      await updateCall(call.call_sid, { status: 'ended', ended_at: new Date().toISOString() });
      return twimlResponse(say(lang, lines.busy), twiml.hangup());
    }
    await updateCall(call.call_sid, { status: 'verified', verified_at: new Date().toISOString(), pin_attempts: 0 });
    return twimlResponse(listen(lang, voiceUrl(url, 'turn'), lines.verified), twiml.redirect(voiceUrl(url, 'turn')));
  }

  const attempts = call.pin_attempts + 1;
  // Nothing typed counts for this call only; a wrong PIN also counts toward locking the account.
  const lockedNow = typed ? await recordWrongPin(access!) : false;
  if (attempts >= MAX_PIN_ATTEMPTS || lockedNow) {
    await updateCall(call.call_sid, { status: 'failed', pin_attempts: attempts });
    after(() => alertFailedPhoneCheck(account, call.from_digits));
    return transferTo(lang, url, lines.securityFail);
  }
  await updateCall(call.call_sid, { pin_attempts: attempts });
  const left = MAX_PIN_ATTEMPTS - attempts;
  const again = typed ? lines.askPinAgain(left) : `${lines.noPinTyped} ${lines.askPin}`;
  return twimlResponse(askDigits(lang, voiceUrl(url, 'verify'), again));
}
