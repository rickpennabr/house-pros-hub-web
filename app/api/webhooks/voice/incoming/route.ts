import { CALL_LINES } from '@/lib/voice/call-script';
import { accountsForNumber, createCall, recentCallsFrom, updateCall } from '@/lib/voice/calls';
import { startVerification } from '@/lib/voice/flow';
import { twiml, twimlResponse, usTenDigits } from '@/lib/voice/twilio';
import { askDigits, forbidden, readTwilio, say, transferTo, voiceEnabled, voiceUrl } from '@/lib/voice/webhook';

export const dynamic = 'force-dynamic';

/** Calls from one number per hour before the line stops answering it. */
const MAX_CALLS_PER_HOUR = 10;

/**
 * Twilio: a call came in to the Hub number. Find the account by caller ID, then greet and ask for the
 * Phone PIN (lib/voice/flow.ts). Several accounts on the number pick one on the keypad first.
 */
export async function POST(request: Request) {
  const twilio = await readTwilio(request);
  if (!twilio) return forbidden();
  const { params, url } = twilio;
  const callSid = params.CallSid ?? '';
  if (!callSid) return forbidden();

  const en = CALL_LINES.en;
  if (!voiceEnabled()) return transferTo('en', url, `${en.welcome} ${en.transferring}`);

  const from = usTenDigits(params.From);
  if (from && (await recentCallsFrom(from)) >= MAX_CALLS_PER_HOUR) {
    return twimlResponse(twiml.hangup());
  }

  const accounts = from ? await accountsForNumber(from) : [];
  const lang = accounts[0]?.locale ?? 'en';
  const lines = CALL_LINES[lang];
  await createCall({
    call_sid: callSid,
    from_digits: from,
    stir: params.StirVerstat ?? null,
    locale: lang,
    choices: accounts,
  });

  if (accounts.length === 0) {
    // Not a Hub number: the public line (a person, or the website for pros and free estimates).
    return twimlResponse(
      say(lang, `${lines.welcome} ${lines.unknownCaller}`),
      askDigits(lang, voiceUrl(url, 'menu'), `${lines.homeownerHelp} ${lines.pressZero}`, 1),
      say(lang, lines.goodbye),
      twiml.hangup()
    );
  }

  if (accounts.length > 1) {
    await updateCall(callSid, { status: 'choosing' });
    const names = accounts.map((account) => account.businessName ?? account.firstName ?? 'your account');
    return twimlResponse(say(lang, `${lines.recorded} ${lines.welcome}`), askDigits(lang, voiceUrl(url, 'choose'), lines.pickAccount(names), 1));
  }

  return startVerification({ call: { call_sid: callSid, stir: params.StirVerstat ?? null }, account: accounts[0], url, lead: lines.recorded });
}
