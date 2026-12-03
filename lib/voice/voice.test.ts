import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callerIdTrusted, maskedPhone, twilioSignature, twiml, usTenDigits, validTwilioSignature, xmlEscape } from './twilio';
import { CALL_LINES, saysGoodbye, soundsLikeEmergency, wantsHuman } from './call-script';
import { LOCK_MINUTES, MAX_FAILED_PER_DAY, accessBlocked, afterWrongPin, hashPin, pinMatches, pinProblem, type PhoneAccessRow } from './phone-pin';
import { callExpired, spokenAnswer } from './conversation';

const params = { CallSid: 'CA123', From: '+17025550123', Digits: '482913' };

test('a Twilio signature is accepted, and any change to the URL, a field or the token is rejected', () => {
  const url = 'https://houseproshub.com/api/webhooks/voice/verify';
  const signature = twilioSignature(url, params, 'secret-token');
  assert.equal(validTwilioSignature(url, params, signature, 'secret-token'), true);
  assert.equal(validTwilioSignature(url, { ...params, Digits: '000000' }, signature, 'secret-token'), false);
  assert.equal(validTwilioSignature(`${url}?x=1`, params, signature, 'secret-token'), false);
  assert.equal(validTwilioSignature(url, params, signature, 'other-token'), false);
  assert.equal(validTwilioSignature(url, params, null, 'secret-token'), false);
  assert.equal(validTwilioSignature(url, params, signature, undefined), false);
});

test('what ProBot says is escaped in TwiML', () => {
  assert.equal(xmlEscape(`Tom & Jerry's <pavers>`), 'Tom &amp; Jerry&apos;s &lt;pavers&gt;');
  assert.match(twiml.say('A & B', { voice: 'Polly.Joanna-Neural', language: 'en-US' }), /<Say voice="Polly.Joanna-Neural" language="en-US">A &amp; B<\/Say>/);
  assert.match(twiml.redirect('https://x.com/answer?turn=1&round=2'), /turn=1&amp;round=2/);
});

test('phone numbers', () => {
  assert.equal(usTenDigits('+1 (702) 232-0411'), '7022320411');
  assert.equal(usTenDigits('702-232-0411'), '7022320411');
  assert.equal(usTenDigits('+44 20 7946 0958'), null);
  assert.equal(maskedPhone('+17022320411'), '(xxx) xxx-0411');
  assert.equal(callerIdTrusted('TN-Validation-Passed-A'), true);
  assert.equal(callerIdTrusted('TN-Validation-Passed-B'), false);
  assert.equal(callerIdTrusted(undefined), false);
});

test('the PIN is stored as a salted hash and checked exactly', async () => {
  const stored = await hashPin('482913');
  assert.notEqual(stored.hash, '482913');
  assert.equal(await pinMatches('482913', stored), true);
  assert.equal(await pinMatches('482914', stored), false);
  assert.equal(await pinMatches('', stored), false);
  const again = await hashPin('482913');
  assert.notEqual(again.salt, stored.salt);
  assert.notEqual(again.hash, stored.hash);
});

test('weak PINs are refused', () => {
  assert.equal(pinProblem('482913'), null);
  assert.ok(pinProblem('12345'));
  assert.ok(pinProblem('111111'));
  assert.ok(pinProblem('123456'));
  assert.ok(pinProblem('654321'));
  assert.ok(pinProblem('12a456'));
});

const row = (over: Partial<PhoneAccessRow> = {}): PhoneAccessRow => ({
  user_id: 'u1',
  enabled: true,
  pin_hash: 'h',
  pin_salt: 's',
  failed_attempts: 0,
  locked_until: null,
  failed_day: null,
  failed_today: 0,
  ...over,
});

test('3 wrong PINs lock phone access for 30 minutes; 5 failed checks in a day turn it off', () => {
  const now = new Date('2026-12-03T15:00:00Z');
  assert.equal(afterWrongPin(row(), now).lockedNow, false);
  const third = afterWrongPin(row({ failed_attempts: 2 }), now);
  assert.equal(third.lockedNow, true);
  assert.equal(third.locked_until, new Date(now.getTime() + LOCK_MINUTES * 60_000).toISOString());
  const fifth = afterWrongPin(row({ failed_day: '2026-12-03', failed_today: MAX_FAILED_PER_DAY - 1 }), now);
  assert.equal(fifth.enabled, false);
  // Yesterday's failures do not count today.
  assert.equal(afterWrongPin(row({ failed_day: '2026-12-02', failed_today: 4 }), now).failed_today, 1);

  assert.equal(accessBlocked(null), 'not_set_up');
  assert.equal(accessBlocked(row({ enabled: false })), 'disabled');
  assert.equal(accessBlocked(row({ locked_until: '2026-12-03T15:10:00Z' }), now), 'locked');
  assert.equal(accessBlocked(row({ locked_until: '2026-12-03T14:00:00Z' }), now), null);
});

test('asking for a person, an emergency, or goodbye', () => {
  for (const text of ['talk to a person', 'can I speak with someone', 'operator', 'quiero hablar con una persona', 'falar com um atendente']) {
    assert.equal(wantsHuman(text), true, text);
  }
  for (const text of ['who owes me money', 'someone owes me 300 dollars', 'which person signed the estimate']) {
    assert.equal(wantsHuman(text), false, text);
  }
  assert.equal(soundsLikeEmergency('I smell gas in the kitchen'), true);
  assert.equal(soundsLikeEmergency('what jobs start tomorrow'), false);
  assert.equal(saysGoodbye("that's all, thanks"), false);
  assert.equal(saysGoodbye("that's all"), true);
  assert.equal(saysGoodbye('bye'), true);
  assert.equal(saysGoodbye('bye the way, who owes me'), false);
});

test('on the phone nothing is saved or sent: drafts go to the Hub to confirm', () => {
  const plain = spokenAnswer({ body: '**Bruce** owes you $6,702.25.', payload: null }, 'en');
  assert.equal(plain, 'Bruce owes you $6,702.25.');
  const draft = spokenAnswer({ body: 'Here is your invoice for Andrew.', payload: { proAction: {} } }, 'en');
  assert.ok(draft.endsWith(CALL_LINES.en.confirmInHub));
  assert.equal(spokenAnswer({ body: '', payload: null }, 'es'), CALL_LINES.es.slowAnswer);
});

test('a verified call ends after 15 minutes', () => {
  const now = Date.parse('2026-12-03T15:20:00Z');
  assert.equal(callExpired({ verified_at: '2026-12-03T15:10:00Z' }, now), false);
  assert.equal(callExpired({ verified_at: '2026-12-03T15:00:00Z' }, now), true);
  assert.equal(callExpired({ verified_at: null }, now), true);
});

test('every line exists in English, Spanish and Portuguese', () => {
  const keys = Object.keys(CALL_LINES.en);
  for (const lang of ['es', 'pt'] as const) assert.deepEqual(Object.keys(CALL_LINES[lang]).sort(), [...keys].sort());
  assert.match(CALL_LINES.en.greetPro('Rick'), /^Hi Rick, hope your day is going well!/);
  assert.match(CALL_LINES.en.securityFail, /for security reasons we cannot continue this conversation.*blessed day, bye!/);
});
