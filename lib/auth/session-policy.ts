/**
 * How long a sign-in lasts, like large business apps do it:
 *
 * - Idle limit: not used for this long, sign in again (crews: 30 days, admin: 12 hours).
 * - Absolute limit: even in daily use, sign in again after this long (crews: 90 days, admin: 7 days).
 *
 * Supabase refresh tokens never expire on their own, so the app enforces this in proxy.ts from the
 * session's own token, with no extra cookie or database read:
 * - "last used" is when the access token was issued (iat). The browser renews it about every hour
 *   while the site is open, so an old iat means nobody used the site since then.
 * - "signed in at" is the earliest sign-in step in the token (amr timestamps); it stays the same
 *   when the token is renewed.
 *
 * The proxy reads the token without verifying it. That is fine here: a forged token is still
 * refused by every route (getUser), and this check can only end a session, never grant one.
 * For a hard server-side limit too, also set Supabase Dashboard > Authentication > Sessions
 * (time-box and inactivity timeout, paid plans) to the same values.
 *
 * Override with SESSION_IDLE_DAYS / SESSION_MAX_DAYS / ADMIN_SESSION_IDLE_HOURS / ADMIN_SESSION_MAX_DAYS.
 *
 * Edge-safe: no Node imports.
 */

const DAY = 24 * 60 * 60;
const HOUR = 60 * 60;

function envNumber(key: string, fallback: number): number {
  const value = Number(process.env[key]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export interface SessionLimits {
  idleSeconds: number;
  maxSeconds: number;
}

export function sessionLimits(isAdmin: boolean): SessionLimits {
  if (isAdmin) {
    return {
      idleSeconds: envNumber('ADMIN_SESSION_IDLE_HOURS', 12) * HOUR,
      maxSeconds: envNumber('ADMIN_SESSION_MAX_DAYS', 7) * DAY,
    };
  }
  return {
    idleSeconds: envNumber('SESSION_IDLE_DAYS', 30) * DAY,
    maxSeconds: envNumber('SESSION_MAX_DAYS', 90) * DAY,
  };
}

export interface SessionTimes {
  /** When the current access token was issued (seconds). */
  issuedAt: number | null;
  /** When the person signed in (seconds): the earliest sign-in step. */
  signedInAt: number | null;
}

/** Read issue time and sign-in time from access-token claims. */
export function sessionTimesFromClaims(claims: { iat?: unknown; amr?: unknown }): SessionTimes {
  const issuedAt = typeof claims.iat === 'number' ? claims.iat : null;
  const steps = Array.isArray(claims.amr)
    ? claims.amr
        .map((step) => (step && typeof step === 'object' ? (step as { timestamp?: unknown }).timestamp : null))
        .filter((time): time is number => typeof time === 'number' && time > 0)
    : [];
  return { issuedAt, signedInAt: steps.length > 0 ? Math.min(...steps) : issuedAt };
}

export type SessionEnd = 'idle' | 'max_age';

/** Why this session must end now, or null while it is still good. */
export function sessionEndReason(times: SessionTimes, limits: SessionLimits, nowSeconds = Math.floor(Date.now() / 1000)): SessionEnd | null {
  if (times.signedInAt !== null && nowSeconds - times.signedInAt > limits.maxSeconds) return 'max_age';
  if (times.issuedAt !== null && nowSeconds - times.issuedAt > limits.idleSeconds) return 'idle';
  return null;
}
