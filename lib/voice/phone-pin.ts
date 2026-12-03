import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

/**
 * The Phone PIN: 6 digits typed on the keypad. Only a scrypt hash with its own salt is stored, so a
 * database leak does not give out PINs, and checking takes long enough that guessing offline is slow.
 */

export const PIN_LENGTH = 6;
/** Wrong PINs in a row before phone access locks. */
export const MAX_PIN_ATTEMPTS = 3;
export const LOCK_MINUTES = 30;
/** Failed checks in one day before phone access turns off (the pro turns it back on in the Hub). */
export const MAX_FAILED_PER_DAY = 5;

const KEY_LENGTH = 32;

/** Six digits, and not an obvious one (123456, 111111, 654321…). */
export function pinProblem(pin: string): string | null {
  if (!/^\d{6}$/.test(pin)) return 'The PIN must be exactly 6 digits.';
  if (/^(\d)\1{5}$/.test(pin)) return 'Pick a PIN that is not one digit repeated.';
  const ascending = '01234567890';
  const descending = '09876543210';
  if (ascending.includes(pin) || descending.includes(pin)) return 'Pick a PIN that is not a simple sequence.';
  return null;
}

export async function hashPin(pin: string, saltHex?: string): Promise<{ hash: string; salt: string }> {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : randomBytes(16);
  const key = await scrypt(pin, salt, KEY_LENGTH);
  return { hash: key.toString('hex'), salt: salt.toString('hex') };
}

export async function pinMatches(pin: string, stored: { hash: string; salt: string }): Promise<boolean> {
  if (!/^\d{6}$/.test(pin)) return false;
  const { hash } = await hashPin(pin, stored.salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(stored.hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface PhoneAccessRow {
  user_id: string;
  enabled: boolean;
  pin_hash: string;
  pin_salt: string;
  failed_attempts: number;
  locked_until: string | null;
  failed_day: string | null;
  failed_today: number;
}

/** Why this account cannot be opened by phone right now, or null when it can. */
export function accessBlocked(row: PhoneAccessRow | null, now = new Date()): 'not_set_up' | 'disabled' | 'locked' | null {
  if (!row) return 'not_set_up';
  if (!row.enabled) return 'disabled';
  if (row.locked_until && new Date(row.locked_until) > now) return 'locked';
  return null;
}

/** The row after one wrong PIN: count it, lock after the third, turn off after the fifth today. */
export function afterWrongPin(row: PhoneAccessRow, now = new Date()): Partial<PhoneAccessRow> & { lockedNow: boolean } {
  const today = now.toISOString().slice(0, 10);
  const failedToday = (row.failed_day === today ? row.failed_today : 0) + 1;
  const attempts = row.failed_attempts + 1;
  const lockedNow = attempts >= MAX_PIN_ATTEMPTS;
  return {
    failed_attempts: lockedNow ? 0 : attempts,
    locked_until: lockedNow ? new Date(now.getTime() + LOCK_MINUTES * 60_000).toISOString() : row.locked_until,
    failed_day: today,
    failed_today: failedToday,
    enabled: failedToday >= MAX_FAILED_PER_DAY ? false : row.enabled,
    lockedNow,
  };
}
