import { CALL_LINES, type CallLang } from '@/lib/voice/call-script';
import { getPhoneAccess, updateCall, type CallerAccount, type CallRow } from '@/lib/voice/calls';
import { accessBlocked } from '@/lib/voice/phone-pin';
import { callerIdTrusted, twiml, twimlResponse } from '@/lib/voice/twilio';
import { askDigits, say, transferTo, voiceUrl } from '@/lib/voice/webhook';

/**
 * The start of a call for one account: greet, then ask for the Phone PIN. Caller ID only picks the
 * account and the greeting; nothing private opens before the PIN.
 */
export async function startVerification(input: {
  call: Pick<CallRow, 'call_sid' | 'stir'>;
  account: CallerAccount;
  url: string;
  /** Said first (the recording notice on the first answer). */
  lead?: string;
}): Promise<Response> {
  const { account } = input;
  const lang: CallLang = account.locale;
  const lines = CALL_LINES[lang];
  const trusted = callerIdTrusted(input.call.stir);
  const lead = input.lead ? say(lang, input.lead) : '';

  // The admin account can do everything: a caller ID the carrier does not vouch for is not enough to try.
  if (account.isAdmin && !trusted) {
    await updateCall(input.call.call_sid, { status: 'failed', user_id: account.userId, locale: lang });
    return transferTo(lang, input.url, lines.securityFail);
  }

  const access = await getPhoneAccess(account.userId);
  const blocked = accessBlocked(access);
  // A greeting by name only when the carrier vouches for the number (a faked caller ID hears no name).
  const greeting = trusted && account.firstName
    ? account.businessId
      ? lines.greetPro(account.firstName)
      : lines.greetCustomer(account.firstName)
    : lines.welcome;

  if (blocked === 'not_set_up' || blocked === 'disabled') {
    await updateCall(input.call.call_sid, { status: 'ended', user_id: account.userId, locale: lang });
    return twimlResponse(lead, say(lang, greeting), say(lang, blocked === 'disabled' ? lines.disabled : lines.notSetUp), say(lang, lines.goodbye), twiml.hangup());
  }
  if (blocked === 'locked') {
    await updateCall(input.call.call_sid, { status: 'failed', user_id: account.userId, locale: lang });
    return transferTo(lang, input.url, `${lines.locked} ${lines.securityFail}`);
  }

  await updateCall(input.call.call_sid, { status: 'verifying', user_id: account.userId, locale: lang });
  return twimlResponse(lead, say(lang, greeting), askDigits(lang, voiceUrl(input.url, 'verify'), lines.askPin));
}
