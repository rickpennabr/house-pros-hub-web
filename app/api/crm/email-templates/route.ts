import { NextRequest, NextResponse } from 'next/server';
import { requireContractor } from '@/lib/crm/require-contractor';
import { BUILT_IN_TEMPLATES, type EmailTemplate } from '@/lib/email/send-files';
import { loadInvoiceEmailBranding } from '@/lib/invoices/reminder';

type Db = Awaited<ReturnType<typeof requireContractor>>['supabase'];

/** The table comes with migration 208 (not in the generated types yet); until then only the built-in templates exist. */
function table(supabase: NonNullable<Db>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- table newer than lib/types/supabase.ts
  return (supabase as unknown as { from: (name: string) => any }).from('pro_crm_email_templates');
}

const missingTable = (message: string | undefined) => Boolean(message && /pro_crm_email_templates|does not exist|schema cache/i.test(message));
const SETUP = 'Saving templates needs a database update (migration 208).';
const toTemplate = (row: Record<string, string>): EmailTemplate => ({ id: row.id, name: row.name, subject: row.subject, body: row.body });

function parse(body: unknown): { name: string; subject: string; body: string } | null {
  const input = (body ?? {}) as Record<string, unknown>;
  const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  const parsed = { name: clean(input.name, 80), subject: clean(input.subject, 200), body: clean(input.body, 5000) };
  return parsed.name && parsed.subject ? parsed : null;
}

/** GET /api/crm/email-templates: built-in templates, then the pro's own. */
export async function GET() {
  const { error, user, supabase } = await requireContractor();
  if (error || !user || !supabase) return error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { data, error: readError } = await table(supabase).select('id, name, subject, body').eq('owner_id', user.id).order('name');
  if (readError && !missingTable(readError.message)) console.error('GET /api/crm/email-templates', readError.message);
  // The sender's name fills {business} in the message before it is sent.
  const branding = await loadInvoiceEmailBranding(supabase as never, user.id, null, null).catch(() => null);
  return NextResponse.json({ templates: [...BUILT_IN_TEMPLATES, ...(data ?? []).map(toTemplate)], canSave: !readError, businessName: branding?.businessName ?? null });
}

/** POST { name, subject, body }: save a new template. */
export async function POST(request: NextRequest) {
  const { error, user, supabase } = await requireContractor();
  if (error || !user || !supabase) return error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const parsed = parse(await request.json().catch(() => null));
  if (!parsed) return NextResponse.json({ error: 'A template needs a name and a subject' }, { status: 400 });
  const { data, error: insertError } = await table(supabase).insert({ owner_id: user.id, ...parsed }).select('id, name, subject, body').single();
  if (insertError || !data) {
    return NextResponse.json({ error: missingTable(insertError?.message) ? SETUP : insertError?.message || 'Could not save the template' }, { status: 500 });
  }
  return NextResponse.json({ template: toTemplate(data) }, { status: 201 });
}

/** PATCH { id, name, subject, body }: change one of the pro's templates. */
export async function PATCH(request: NextRequest) {
  const { error, user, supabase } = await requireContractor();
  if (error || !user || !supabase) return error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === 'string' ? body.id : '';
  const parsed = parse(body);
  if (!id || !parsed) return NextResponse.json({ error: 'A template needs a name and a subject' }, { status: 400 });
  const { data, error: updateError } = await table(supabase)
    .update({ ...parsed, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('owner_id', user.id)
    .select('id, name, subject, body')
    .maybeSingle();
  if (updateError) return NextResponse.json({ error: missingTable(updateError.message) ? SETUP : updateError.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Template not found' }, { status: 404 });
  return NextResponse.json({ template: toTemplate(data) });
}

/** DELETE ?id=: remove one of the pro's templates (built-in ones stay). */
export async function DELETE(request: NextRequest) {
  const { error, user, supabase } = await requireContractor();
  if (error || !user || !supabase) return error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const id = request.nextUrl.searchParams.get('id') ?? '';
  if (!id || id.startsWith('builtin-')) return NextResponse.json({ error: 'Built-in templates cannot be deleted' }, { status: 400 });
  const { error: deleteError } = await table(supabase).delete().eq('id', id).eq('owner_id', user.id);
  if (deleteError) return NextResponse.json({ error: missingTable(deleteError.message) ? SETUP : deleteError.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
