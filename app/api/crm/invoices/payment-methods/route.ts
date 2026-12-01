import { NextResponse } from 'next/server';
import { requireContractor } from '@/lib/crm/require-contractor';
import { PAYMENT_METHODS } from '@/lib/crm/invoice-books';

/**
 * GET /api/crm/invoices/payment-methods
 * Payment methods this pro typed in before (Venmo, Cash App…), newest first, so the
 * method pickers list them next to the usual ones.
 */
export async function GET() {
  const { error: authError, user, supabase } = await requireContractor();
  if (authError || !user) return authError;

  const { data } = await supabase
    .from('pro_crm_invoice_payments')
    .select('method')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: false })
    .limit(500);

  const usual = new Set<string>(PAYMENT_METHODS);
  const seen = new Set<string>();
  const methods: string[] = [];
  for (const row of (data ?? []) as { method: string | null }[]) {
    const method = row.method?.trim();
    if (!method || usual.has(method) || seen.has(method.toLowerCase())) continue;
    seen.add(method.toLowerCase());
    methods.push(method);
    if (methods.length >= 20) break;
  }
  return NextResponse.json({ methods });
}
