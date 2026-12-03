import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireContractor } from '@/lib/crm/require-contractor';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { brandedEmail, hubEmailBrand } from '@/lib/email/branded-layout';
import { getResendClient, getResendFromEmail } from '@/lib/utils/resend';
import { getPhoneAccess, savePin, setPhoneAccessEnabled } from '@/lib/voice/calls';
import { accessBlocked, pinProblem } from '@/lib/voice/phone-pin';
import { maskedPhone, speakablePhone } from '@/lib/voice/twilio';

const SETUP_ERROR = 'Run migration 204_probot_phone.sql in Supabase to turn on phone access.';

function missingTable(message: string): boolean {
  return /probot_phone_access|probot_calls|schema cache|does not exist/i.test(message);
}

async function notifyPinChange(email: string | undefined, heading: string, line: string): Promise<void> {
  if (!email) return;
  try {
    await getResendClient().emails.send({
      from: getResendFromEmail(),
      to: email,
      subject: heading,
      html: brandedEmail({
        brand: hubEmailBrand(),
        heading,
        paragraphs: [line, 'If you did not do this, change your password and your Phone PIN right away, and contact support.'],
      }),
    });
  } catch (error) {
    console.error('[voice] PIN notice failed', error instanceof Error ? error.message : error);
  }
}

/**
 * GET: this pro's phone access. Whether a PIN is set (never the PIN), on or off, locked, the Hub's
 * number to call, the phone on their account, and their recent calls.
 */
export async function GET() {
  const { error: authError, user } = await requireContractor();
  if (authError || !user) return authError!;
  try {
    const access = await getPhoneAccess(user.id);
    const db = createServiceRoleClient() as unknown as SupabaseClient;
    const [{ data: profile }, { data: calls }] = await Promise.all([
      db.from('profiles').select('phone').eq('id', user.id).maybeSingle(),
      db.from('probot_calls').select('started_at, status, from_digits').eq('user_id', user.id).order('started_at', { ascending: false }).limit(10),
    ]);
    const hub = process.env.TWILIO_PHONE_NUMBER?.trim();
    const blocked = accessBlocked(access);
    return NextResponse.json({
      set: Boolean(access),
      enabled: access?.enabled ?? false,
      locked: blocked === 'locked',
      lockedUntil: blocked === 'locked' ? access?.locked_until : null,
      hubNumber: hub ? speakablePhone(hub) : null,
      accountPhone: (profile?.phone as string | null) ?? null,
      calls: (calls ?? []).map((call) => ({ at: call.started_at, status: call.status, from: maskedPhone(call.from_digits as string | null) })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load phone access';
    return NextResponse.json({ error: missingTable(message) ? SETUP_ERROR : message }, { status: 500 });
  }
}

/** PUT { pin, confirm }: set or change the Phone PIN (turns phone access on and clears any lock). */
export async function PUT(request: NextRequest) {
  const { error: authError, user } = await requireContractor();
  if (authError || !user) return authError!;
  const body = (await request.json().catch(() => null)) as { pin?: unknown; confirm?: unknown } | null;
  const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';
  if (pin !== (typeof body?.confirm === 'string' ? body.confirm.trim() : '')) {
    return NextResponse.json({ error: 'The two PINs do not match.' }, { status: 400 });
  }
  const problem = pinProblem(pin);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  try {
    const had = Boolean(await getPhoneAccess(user.id));
    await savePin(user.id, pin);
    await notifyPinChange(user.email, had ? 'Your Phone PIN was changed' : 'Phone access to ProBot is on', had ? 'The Phone PIN for calling ProBot on your House Pros Hub account was changed.' : 'You can now call ProBot from the phone on your account and enter your Phone PIN to talk about your business.');
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save the PIN';
    return NextResponse.json({ error: missingTable(message) ? SETUP_ERROR : message }, { status: 500 });
  }
}

/** PATCH { enabled }: turn phone access off, or back on (which also clears a lock). */
export async function PATCH(request: NextRequest) {
  const { error: authError, user } = await requireContractor();
  if (authError || !user) return authError!;
  const body = (await request.json().catch(() => null)) as { enabled?: unknown } | null;
  if (typeof body?.enabled !== 'boolean') return NextResponse.json({ error: 'enabled must be true or false' }, { status: 400 });
  try {
    if (!(await getPhoneAccess(user.id))) return NextResponse.json({ error: 'Set a Phone PIN first.' }, { status: 400 });
    await setPhoneAccessEnabled(user.id, body.enabled);
    if (!body.enabled) await notifyPinChange(user.email, 'Phone access to ProBot is off', 'Calls to ProBot can no longer open your House Pros Hub account.');
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save';
    return NextResponse.json({ error: missingTable(message) ? SETUP_ERROR : message }, { status: 500 });
  }
}
