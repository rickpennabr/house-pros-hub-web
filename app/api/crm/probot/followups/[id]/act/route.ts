import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireContractor } from '@/lib/crm/require-contractor';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { CrmDb } from '@/lib/crm/crm-scope';
import type { Json } from '@/lib/types/supabase';
import { resolvePublicSiteUrl } from '@/lib/utils/publicSiteUrl';
import { sendReviewRequest, setJobStartDate } from '@/lib/crm/job-continuity';

const bodySchema = z.discriminatedUnion('do', [
  /** Deposit paid card: put the start date on the job and email it to the customer. Closes the card. */
  z.object({ do: z.literal('start_date'), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), locale: z.string().max(5).optional() }),
  /** Job done card: email the customer a review request now. The card stays open (final invoice). */
  z.object({ do: z.literal('review'), locale: z.string().max(5).optional() }),
]);

/** POST /api/crm/probot/followups/[id]/act — a ProBot card button that does the work itself. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { error: authError, user } = await requireContractor();
  if (authError || !user) return authError!;
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'Invalid card' }, { status: 400 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Pick a date' }, { status: 400 });

  const admin = createServiceRoleClient();
  const db = admin as unknown as CrmDb;
  const { data: row } = await db.from('probot_followups').select('id, owner_id, message_id, kind').eq('id', id).maybeSingle();
  const card = row as { id: string; owner_id: string; message_id: string | null; kind: string } | null;
  if (!card || card.owner_id !== user.id) return NextResponse.json({ error: 'Card not found' }, { status: 404 });

  const { data: message } = card.message_id
    ? await admin.from('probot_messages').select('payload').eq('id', card.message_id).maybeSingle()
    : { data: null };
  const payload = (message?.payload && typeof message.payload === 'object' && !Array.isArray(message.payload) ? message.payload : {}) as Record<string, unknown>;
  const current = (payload.followup && typeof payload.followup === 'object' ? payload.followup : {}) as Record<string, unknown>;
  const baseUrl = resolvePublicSiteUrl(request.nextUrl.origin);
  const now = new Date().toISOString();
  let changes: Record<string, unknown>;

  if (parsed.data.do === 'start_date') {
    const estimateId = typeof current.estimateId === 'string' ? current.estimateId : null;
    if (card.kind !== 'deposit_paid' || !estimateId) return NextResponse.json({ error: 'This card has no job' }, { status: 400 });
    const result = await setJobStartDate({ ownerId: user.id, estimateId, startDate: parsed.data.date, baseUrl, locale: parsed.data.locale });
    if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 });
    await db.from('probot_followups').update({ status: 'done', acted_at: now }).eq('id', id);
    changes = { status: 'done', outcome: 'start_set', actedAt: now, startDate: parsed.data.date, projectId: result.projectId, customerEmailed: result.emailed };
  } else {
    const customerId = typeof current.customerId === 'string' ? current.customerId : null;
    if (!customerId) return NextResponse.json({ error: 'This card has no customer' }, { status: 400 });
    const result = await sendReviewRequest({
      ownerId: user.id,
      customerId,
      baseUrl,
      locale: parsed.data.locale,
      offerMaintenance: current.offerMaintenance === true,
      force: true,
    });
    if (result !== 'sent') {
      return NextResponse.json(
        { error: result === 'skipped' ? 'No email on this customer, or your business has no public page for reviews yet' : 'Could not send the email' },
        { status: 400 }
      );
    }
    changes = { reviewAsked: now };
  }

  if (card.message_id) {
    await admin
      .from('probot_messages')
      .update({ payload: { ...payload, followup: { ...current, ...changes } } as unknown as Json })
      .eq('id', card.message_id);
  }
  return NextResponse.json(changes);
}
