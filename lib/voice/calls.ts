import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { brandedEmail, hubEmailBrand } from '@/lib/email/branded-layout';
import { getResendClient, getResendFromEmail } from '@/lib/utils/resend';
import { sendBusinessPushNotification } from '@/lib/services/pushNotificationService';
import type { ProbotTurn } from '@/lib/chat/probot-ai';
import { callLang, type CallLang } from '@/lib/voice/call-script';
import { afterWrongPin, hashPin, type PhoneAccessRow } from '@/lib/voice/phone-pin';
import { maskedPhone } from '@/lib/voice/twilio';

/**
 * ProBot phone calls in the database (migration 204): who is calling, the call's state, the PIN and
 * its lockout. Service role only; the tables are not in the generated types yet.
 */

function db(): SupabaseClient {
  return createServiceRoleClient() as unknown as SupabaseClient;
}

export type CallStatus = 'ringing' | 'choosing' | 'verifying' | 'verified' | 'failed' | 'transferred' | 'ended' | 'abandoned';

export interface CallerAccount {
  userId: string;
  firstName: string;
  locale: CallLang;
  /** Their business (they are a pro), or null for a homeowner. */
  businessId: string | null;
  businessName: string | null;
  isAdmin: boolean;
}

export interface CallRow {
  call_sid: string;
  from_digits: string | null;
  user_id: string | null;
  stir: string | null;
  status: CallStatus;
  locale: CallLang;
  pin_attempts: number;
  verified_at: string | null;
  choices: CallerAccount[] | null;
  transcript: ProbotTurn[];
  pending: { turn: number; status: 'working' | 'ready'; text: string; startedAt: string } | null;
  silent_turns: number;
  started_at: string;
  ended_at: string | null;
}

/* ---------- who is calling ---------- */

/** Accounts whose profile phone is this number. Accounts that are banned in Supabase are left out. */
export async function accountsForNumber(tenDigits: string): Promise<CallerAccount[]> {
  const client = db();
  const { data: profiles, error } = await client
    .from('profiles')
    .select('id, first_name, preferred_locale')
    .in('phone_digits', [tenDigits, `1${tenDigits}`])
    .limit(5);
  if (error || !profiles?.length) return [];
  const ids = profiles.map((row) => row.id as string);
  const { data: businesses } = await client
    .from('businesses')
    .select('id, owner_id, business_name, is_active')
    .in('owner_id', ids);
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? '';
  const accounts: CallerAccount[] = [];
  for (const profile of profiles) {
    const { data: auth } = await client.auth.admin.getUserById(profile.id as string);
    const user = auth?.user;
    if (!user) continue;
    const bannedUntil = (user as { banned_until?: string | null }).banned_until;
    if (bannedUntil && new Date(bannedUntil) > new Date()) continue;
    const business = (businesses ?? []).find((row) => row.owner_id === profile.id && row.is_active !== false);
    accounts.push({
      userId: profile.id as string,
      firstName: ((profile.first_name as string | null) ?? '').trim().split(/\s+/)[0] ?? '',
      locale: callLang(profile.preferred_locale as string | null),
      businessId: (business?.id as string | undefined) ?? null,
      businessName: (business?.business_name as string | undefined) ?? null,
      isAdmin: Boolean(adminEmail && user.email?.toLowerCase() === adminEmail),
    });
  }
  return accounts;
}

/* ---------- the call row ---------- */

export async function getCall(callSid: string): Promise<CallRow | null> {
  const { data } = await db().from('probot_calls').select('*').eq('call_sid', callSid).maybeSingle();
  return (data as CallRow | null) ?? null;
}

export async function createCall(row: Partial<CallRow> & { call_sid: string }): Promise<void> {
  const { error } = await db().from('probot_calls').upsert(row, { onConflict: 'call_sid', ignoreDuplicates: true });
  if (error) console.error('[voice] call row not saved', error.message);
}

export async function updateCall(callSid: string, patch: Partial<CallRow> & { ended_at?: string }): Promise<void> {
  const { error } = await db().from('probot_calls').update(patch).eq('call_sid', callSid);
  if (error) console.error('[voice] call row not updated', error.message);
}

/** Another live, verified call for this account (the same pro on two lines). */
export async function otherLiveCall(userId: string, callSid: string): Promise<boolean> {
  const since = new Date(Date.now() - 20 * 60_000).toISOString();
  const { data } = await db()
    .from('probot_calls')
    .select('call_sid')
    .eq('user_id', userId)
    .eq('status', 'verified')
    .is('ended_at', null)
    .gte('started_at', since)
    .neq('call_sid', callSid)
    .limit(1);
  return Boolean(data?.length);
}

/** Calls from this number in the last hour (more than 10 is refused). */
export async function recentCallsFrom(fromDigits: string): Promise<number> {
  const since = new Date(Date.now() - 60 * 60_000).toISOString();
  const { count } = await db()
    .from('probot_calls')
    .select('call_sid', { count: 'exact', head: true })
    .eq('from_digits', fromDigits)
    .gte('started_at', since);
  return count ?? 0;
}

/* ---------- the PIN ---------- */

export async function getPhoneAccess(userId: string): Promise<PhoneAccessRow | null> {
  const { data } = await db().from('probot_phone_access').select('*').eq('user_id', userId).maybeSingle();
  return (data as PhoneAccessRow | null) ?? null;
}

export async function savePin(userId: string, pin: string): Promise<void> {
  const { hash, salt } = await hashPin(pin);
  const { error } = await db().from('probot_phone_access').upsert(
    {
      user_id: userId,
      enabled: true,
      pin_hash: hash,
      pin_salt: salt,
      failed_attempts: 0,
      locked_until: null,
      failed_today: 0,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
  if (error) throw new Error(error.message);
}

export async function setPhoneAccessEnabled(userId: string, enabled: boolean): Promise<void> {
  const patch = enabled
    ? { enabled, failed_attempts: 0, locked_until: null, failed_today: 0, updated_at: new Date().toISOString() }
    : { enabled, updated_at: new Date().toISOString() };
  const { error } = await db().from('probot_phone_access').update(patch).eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function recordRightPin(userId: string): Promise<void> {
  await db().from('probot_phone_access').update({ failed_attempts: 0 }).eq('user_id', userId);
}

/** Counts a wrong PIN; true when phone access just locked. */
export async function recordWrongPin(row: PhoneAccessRow): Promise<boolean> {
  const { lockedNow, ...patch } = afterWrongPin(row);
  await db().from('probot_phone_access').update({ ...patch, updated_at: new Date().toISOString() }).eq('user_id', row.user_id);
  return lockedNow;
}

/* ---------- alerts ---------- */

/**
 * "Someone tried to enter your Hub by phone": email and push to the account owner after a failed check.
 * Only the last 4 digits of the number are shown.
 */
export async function alertFailedPhoneCheck(account: CallerAccount, fromRaw: string | null): Promise<void> {
  const from = maskedPhone(fromRaw);
  const when = new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short' });
  const text = `Someone tried to enter your House Pros Hub account by phone from ${from} on ${when} and did not pass the Phone PIN.`;
  try {
    const { data } = await db().auth.admin.getUserById(account.userId);
    const email = data?.user?.email;
    if (email) {
      await getResendClient().emails.send({
        from: getResendFromEmail(),
        to: email,
        subject: 'Someone tried to enter your Hub by phone',
        html: brandedEmail({
          brand: hubEmailBrand(),
          heading: 'Phone sign-in did not pass',
          paragraphs: [
            text,
            'If this was you, nothing else to do. If not, change your Phone PIN in the Hub under ProBot settings, or turn phone access off.',
          ],
        }),
      });
    }
  } catch (error) {
    console.error('[voice] alert email failed', error instanceof Error ? error.message : error);
  }
  if (account.businessId) {
    await sendBusinessPushNotification(account.businessId, 'Phone sign-in did not pass', `A caller from ${from} did not pass your Phone PIN.`, `/${account.locale}/crm/probot-settings`).catch(() => undefined);
  }
}
