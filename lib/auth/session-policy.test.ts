import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionEndReason, sessionLimits, sessionTimesFromClaims } from './session-policy';

const DAY = 86400;
const now = 2_000_000_000;

test('sign-in time is the earliest step and survives a token renewal', () => {
  const times = sessionTimesFromClaims({
    iat: now - 60,
    amr: [{ method: 'totp', timestamp: now - 5 * DAY }, { method: 'password', timestamp: now - 6 * DAY }],
  });
  assert.equal(times.signedInAt, now - 6 * DAY);
  assert.equal(times.issuedAt, now - 60);
});

test('a crew session in daily use stays', () => {
  const limits = sessionLimits(false);
  assert.equal(sessionEndReason({ issuedAt: now - 3600, signedInAt: now - 40 * DAY }, limits, now), null);
});

test('not used for over 30 days ends', () => {
  const limits = sessionLimits(false);
  assert.equal(sessionEndReason({ issuedAt: now - 31 * DAY, signedInAt: now - 31 * DAY }, limits, now), 'idle');
});

test('over 90 days since sign-in ends even in daily use', () => {
  const limits = sessionLimits(false);
  assert.equal(sessionEndReason({ issuedAt: now - 60, signedInAt: now - 91 * DAY }, limits, now), 'max_age');
});

test('admin: 12 hours idle or 7 days ends', () => {
  const limits = sessionLimits(true);
  assert.equal(sessionEndReason({ issuedAt: now - 13 * 3600, signedInAt: now - DAY }, limits, now), 'idle');
  assert.equal(sessionEndReason({ issuedAt: now - 60, signedInAt: now - 8 * DAY }, limits, now), 'max_age');
  assert.equal(sessionEndReason({ issuedAt: now - 3600, signedInAt: now - DAY }, limits, now), null);
});

test('a token without times is left alone', () => {
  assert.equal(sessionEndReason(sessionTimesFromClaims({}), sessionLimits(false), now), null);
});
