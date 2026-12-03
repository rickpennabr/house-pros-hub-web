import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Twilio voice webhooks: proof that a request really came from Twilio, and TwiML (the XML that tells
 * Twilio what to say and do). Server only.
 */

/**
 * Twilio signs each webhook: HMAC-SHA1 (auth token) of the full URL it called followed by every POST
 * field, sorted by name, as name+value. Base64. Compared in constant time.
 * https://www.twilio.com/docs/usage/webhooks/webhooks-security
 */
export function twilioSignature(url: string, params: Record<string, string>, authToken: string): string {
  const data = Object.keys(params)
    .sort()
    .reduce((text, key) => text + key + params[key], url);
  return createHmac('sha1', authToken).update(Buffer.from(data, 'utf8')).digest('base64');
}

export function validTwilioSignature(
  url: string,
  params: Record<string, string>,
  signature: string | null,
  authToken: string | undefined
): boolean {
  if (!signature || !authToken) return false;
  const expected = Buffer.from(twilioSignature(url, params, authToken));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/**
 * The URL Twilio called, as Twilio saw it. Behind Vercel or ngrok the request URL inside the server can
 * differ (host, http vs https), so the forwarded host and scheme win, or VOICE_PUBLIC_URL when set.
 */
export function publicRequestUrl(request: { url: string; headers: { get(name: string): string | null } }): string {
  const inside = new URL(request.url);
  const base = process.env.VOICE_PUBLIC_URL?.trim().replace(/\/$/, '');
  if (base) return `${base}${inside.pathname}${inside.search}`;
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? inside.host;
  const proto = (request.headers.get('x-forwarded-proto') ?? inside.protocol.replace(':', '')).split(',')[0].trim();
  return `${proto}://${host}${inside.pathname}${inside.search}`;
}

/* ---------- TwiML ---------- */

export function xmlEscape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

type Attrs = Record<string, string | number | boolean | undefined>;

function attrs(values: Attrs): string {
  return Object.entries(values)
    .filter(([, value]) => value !== undefined && value !== false)
    .map(([key, value]) => ` ${key}="${xmlEscape(String(value))}"`)
    .join('');
}

/** One TwiML verb. Children are TwiML already (built by these helpers), text is escaped. */
export const twiml = {
  say: (text: string, voice: { voice: string; language: string }) =>
    `<Say${attrs({ voice: voice.voice, language: voice.language })}>${xmlEscape(text)}</Say>`,
  play: (url: string) => `<Play>${xmlEscape(url)}</Play>`,
  pause: (seconds: number) => `<Pause${attrs({ length: seconds })}/>`,
  redirect: (url: string) => `<Redirect${attrs({ method: 'POST' })}>${xmlEscape(url)}</Redirect>`,
  hangup: () => '<Hangup/>',
  /** Keypad or speech. Whatever is said inside plays while Twilio listens. */
  gather: (options: Attrs, inner: string) => `<Gather${attrs({ method: 'POST', ...options })}>${inner}</Gather>`,
  dial: (number: string, options: Attrs) => `<Dial${attrs({ method: 'POST', ...options })}><Number>${xmlEscape(number)}</Number></Dial>`,
  record: (options: Attrs) => `<Record${attrs({ method: 'POST', ...options })}/>`,
};

export function twimlResponse(...verbs: string[]): Response {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${verbs.join('')}</Response>`, {
    status: 200,
    headers: { 'Content-Type': 'text/xml; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/* ---------- phone numbers ---------- */

/** The last 10 digits of a US number ("+1 (702) 232-0411" → "7022320411"), or null. */
export function usTenDigits(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) return digits.slice(1);
  if (digits.length === 10) return digits;
  return null;
}

/** "(702) 232-0411" style, or the raw text when it is not a US number. */
export function speakablePhone(raw: string): string {
  const ten = usTenDigits(raw);
  return ten ? `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}` : raw;
}

/** For alerts: only the last 4 digits. */
export function maskedPhone(raw: string | null | undefined): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  return digits.length >= 4 ? `(xxx) xxx-${digits.slice(-4)}` : 'an unknown number';
}

/** STIR/SHAKEN: the carrier vouches for the caller's number (full attestation). */
export function callerIdTrusted(stirVerstat: string | null | undefined): boolean {
  return stirVerstat === 'TN-Validation-Passed-A';
}
