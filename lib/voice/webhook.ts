import { COMPANY_INFO } from '@/lib/constants/company';
import { CALL_LINES, CALL_VOICE, type CallLang } from '@/lib/voice/call-script';
import { publicRequestUrl, twiml, twimlResponse, usTenDigits, validTwilioSignature } from '@/lib/voice/twilio';

/**
 * Shared parts of the Twilio voice webhooks (app/api/webhooks/voice/*): the signature check, the
 * routes' addresses, listening for speech, and the transfer to a person.
 */

export const VOICE_BASE = '/api/webhooks/voice';

export function voiceEnabled(): boolean {
  return process.env.PROBOT_PHONE_ENABLED?.trim() === '1';
}

/** The person calls are transferred to (default: the Hub support line). E.164. */
export function humanNumber(): string {
  const ten = usTenDigits(process.env.HUB_HUMAN_PHONE) ?? usTenDigits(COMPANY_INFO.supportPhone) ?? '';
  return ten ? `+1${ten}` : '';
}

/**
 * A short music clip (5 to 10 seconds) played before the transfer rings. It plays to the end before
 * dialing, so it must be short; none when VOICE_HOLD_MUSIC_URL is not set (the caller hears ringing).
 */
export function holdMusicUrl(): string | null {
  return process.env.VOICE_HOLD_MUSIC_URL?.trim() || null;
}

/**
 * The POST fields of a Twilio webhook, or null when the request is not signed by Twilio (a forged call
 * gets 403). In development without a token set, the check can be skipped with VOICE_SKIP_SIGNATURE=1.
 */
export async function readTwilio(request: Request): Promise<{ params: Record<string, string>; url: string } | null> {
  const form = await request.formData();
  const params: Record<string, string> = {};
  form.forEach((value, key) => {
    if (typeof value === 'string') params[key] = value;
  });
  const url = publicRequestUrl(request);
  const skip = process.env.NODE_ENV !== 'production' && process.env.VOICE_SKIP_SIGNATURE?.trim() === '1';
  if (!skip && !validTwilioSignature(url, params, request.headers.get('x-twilio-signature'), process.env.TWILIO_AUTH_TOKEN?.trim())) {
    console.warn('[voice] rejected a webhook without a valid Twilio signature', new URL(url).pathname);
    return null;
  }
  return { params, url };
}

export function forbidden(): Response {
  return new Response('Forbidden', { status: 403 });
}

/** Absolute URL of another voice route on the same host Twilio called. */
export function voiceUrl(fromUrl: string, path: string): string {
  const base = new URL(fromUrl);
  return `${base.origin}${VOICE_BASE}/${path}`;
}

export function say(lang: CallLang, text: string): string {
  return twiml.say(text, CALL_VOICE[lang]);
}

/** Ask, then listen for speech; silence goes to the same route with no SpeechResult. */
export function listen(lang: CallLang, actionUrl: string, prompt: string): string {
  return twiml.gather(
    {
      input: 'speech',
      action: actionUrl,
      language: CALL_VOICE[lang].language,
      speechTimeout: 'auto',
      timeout: 6,
      actionOnEmptyResult: true,
      speechModel: 'phone_call',
      enhanced: true,
    },
    prompt ? say(lang, prompt) : ''
  );
}

/** Six digits on the keypad (never spoken: speech can be overheard and is logged by speech-to-text). */
export function askDigits(lang: CallLang, actionUrl: string, prompt: string, numDigits = 6): string {
  return twiml.gather(
    { input: 'dtmf', numDigits, timeout: 10, finishOnKey: '#', action: actionUrl, actionOnEmptyResult: true },
    say(lang, prompt)
  );
}

/**
 * "I'm transferring you…": the line, hold music, then ring the person for 20 seconds. If nobody answers,
 * the caller can leave a voicemail.
 */
export function transferTo(lang: CallLang, fromUrl: string, line: string = CALL_LINES[lang].transferring): Response {
  const number = humanNumber();
  if (!number) return twimlResponse(say(lang, line), say(lang, CALL_LINES[lang].goodbye), twiml.hangup());
  const music = holdMusicUrl();
  return twimlResponse(
    say(lang, line),
    music ? twiml.play(music) : '',
    twiml.dial(number, { timeout: 20, answerOnBridge: true, action: voiceUrl(fromUrl, `voicemail?lang=${lang}`) })
  );
}
