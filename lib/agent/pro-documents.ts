/**
 * ProBot and one estimate or invoice.
 * - get_document reads it: lines, total, deposit, paid and balance ("what's on the Smith estimate?").
 * - edit_document PREPARES changing its lines: a price, a quantity, a name, a line added ("at my
 *   usual price" too) or removed, and an estimate's deposit ("make the pavers 11 a foot", "add
 *   sealing", "take off the haul away"). Estimates go through PUT /api/crm/estimates/[id], invoices
 *   through PATCH /api/crm/invoices/[id], the same routes and checks as the CRM editor.
 * - mark_estimate PREPARES marking an estimate accepted or declined when the customer answered in
 *   person or by phone (accepting makes the deposit invoice, as in the CRM).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OpenAiTool } from '@/lib/agent/tools';
// pro-tools lists get_document; both sides only call each other at run time.
import { customerNames, customersNamed, sameSound, usd, type ProToolResult } from '@/lib/agent/pro-tools';
import { dictatedInvoice } from '@/lib/agent/pro-actions';
import { dictatedLineItemsParam, withSavedPrices } from '@/lib/agent/pro-prices';
import { discountCents, discountFromRow, discountedTotalCents, type DocumentDiscount } from '@/lib/crm/document-discount';
import { redactForModel } from '@/lib/chat/probot-redact';
import type { ChatProAction } from '@/lib/types/chat';

type Db = ReturnType<typeof createServiceRoleClient>;
export type DocKind = 'estimate' | 'invoice';

/** A saved line; other keys (an expense link, a cost) ride along untouched. */
export type DocLine = Record<string, unknown> & {
  product_or_service: string | null;
  description: string | null;
  unit: string | null;
  qty: number;
  rate_cents: number;
  amount_cents: number;
};

export interface LoadedDoc {
  kind: DocKind;
  id: string;
  /** EST-1007, INV-1042. */
  label: string;
  status: string;
  customer: string;
  lines: DocLine[];
  totalCents: number;
  /** Estimates. */
  depositCents: number;
  /** Invoices. */
  paidCents: number;
  discount: DocumentDiscount | null;
  date: string | null;
  dueDate: string | null;
  note: string | null;
}

/** Lines a Confirm card keeps (lib/chat/proagent-policy.ts trims to this). */
const CARD_LINES = 5;

const money = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const text = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const num = (value: unknown) => (typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value.replace(/[$,]/g, '')) : NaN);
const docNumber = (value: unknown) => text(value, 40).replace(/[^\w-]/g, '');

function readLines(raw: unknown): DocLine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((line): line is Record<string, unknown> => Boolean(line) && typeof line === 'object')
    .map((line) => {
      const qty = Number(line.qty);
      const rate = Number(line.rate_cents);
      const amount = Number(line.amount_cents);
      return {
        ...line,
        product_or_service: typeof line.product_or_service === 'string' ? line.product_or_service : null,
        description: typeof line.description === 'string' ? line.description : null,
        unit: typeof line.unit === 'string' ? line.unit : null,
        qty: Number.isFinite(qty) ? qty : 0,
        rate_cents: Number.isFinite(rate) ? Math.round(rate) : 0,
        amount_cents: Number.isFinite(amount) ? Math.round(amount) : Math.round((Number.isFinite(qty) ? qty : 0) * (Number.isFinite(rate) ? rate : 0)),
      };
    });
}

export function lineName(line: DocLine, index: number): string {
  return line.product_or_service?.trim() || line.description?.trim() || `Line ${index + 1}`;
}

/** "Pavers installation (Backyard), 400 sq ft × $12.00" */
function lineText(line: DocLine, index: number): string {
  const detail = line.product_or_service && line.description ? ` (${line.description})` : '';
  const measure = line.unit || line.qty !== 1 ? `, ${line.qty.toLocaleString('en-US')}${line.unit ? ` ${line.unit}` : ''} × ${money(line.rate_cents)}` : '';
  return `${lineName(line, index)}${detail}${measure}`;
}

const STATUS_WORD: Record<string, string> = {
  draft: 'Draft',
  sent: 'Sent',
  accepted: 'Accepted',
  declined: 'Declined',
  partial: 'Partly paid',
  overdue: 'Overdue',
  paid: 'Paid',
  cancelled: 'Cancelled',
};

/** One estimate or invoice by number or customer, among the statuses given (any when null), or the question to ask. */
async function findDoc(
  db: Db,
  ownerId: string,
  kind: DocKind,
  args: Record<string, unknown>,
  statuses: string[] | null,
  /** With no number said and several found, the one in this status (the draft being worked on; the sent one a customer answered). */
  prefer: 'draft' | 'sent' = 'draft'
): Promise<LoadedDoc | { error: string; none?: true }> {
  const number = docNumber(args.number);
  const customer = text(args.customer, 80);
  if (!number && !customer) return { error: `Ask which ${kind} (the number or the customer).` };
  // One query for either table; the columns differ, so read the row whole.
  let query = (db as unknown as SupabaseClient)
    .from(kind === 'invoice' ? 'pro_crm_invoices' : 'pro_crm_estimates')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false })
    .limit(10);
  if (statuses) query = query.in('status', statuses);
  if (number) query = query.or(kind === 'invoice' ? `invoice_number.ilike.%${number}%,display_id.ilike.%${number}%` : `display_id.ilike.%${number}%`);
  if (customer) {
    const people = await customersNamed(db, ownerId, customer);
    if (people.length === 0) return { error: `No customer matches "${customer}". Ask them to say the name again.` };
    query = query.in('customer_id', people.map((row) => row.id));
  }
  const { data, error } = await query;
  if (error) return { error: 'Could not read it right now. Tell them to try again in a moment.' };
  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const label = (row: Record<string, unknown>) => String(row.invoice_number || row.display_id || kind);
  if (rows.length === 0) {
    return {
      error: `No ${statuses ? `${statuses.join(' or ')} ` : ''}${kind} matches${number ? ` "${number}"` : ''}${customer ? ` for "${customer}"` : ''}. Ask which one they mean.`,
      none: true,
    };
  }
  const preferred = rows.filter((row) => row.status === prefer);
  const picked = rows.length > 1 && !number && preferred.length === 1 ? preferred : rows;
  if (picked.length > 1) {
    const listed = picked.slice(0, 5).map((row) => `${label(row)} (${STATUS_WORD[String(row.status)] ?? row.status}, ${money(Number(row.amount_cents) || 0)})`);
    return { error: `Several ${kind}s match: ${listed.join('; ')}. Ask which one.` };
  }
  const row = picked[0];
  const names = await customerNames(db, ownerId, [String(row.customer_id ?? '')]);
  return {
    kind,
    id: String(row.id),
    label: label(row),
    status: String(row.status),
    customer: names.get(String(row.customer_id)) ?? 'Customer',
    lines: readLines(row.line_items),
    totalCents: Number(row.amount_cents) || 0,
    depositCents: Number(row.deposit_cents) || 0,
    paidCents: Number(row.payment_applied_cents) || 0,
    discount: discountFromRow(row),
    date: typeof row.invoice_date === 'string' ? row.invoice_date : typeof row.created_at === 'string' ? row.created_at.slice(0, 10) : null,
    dueDate: typeof row.due_date === 'string' ? row.due_date : null,
    note: typeof row.note === 'string' && row.note.trim() ? row.note.trim() : null,
  };
}

const kindParam = { type: 'string', enum: ['estimate', 'invoice'] };
const numberParam = { type: 'string', description: 'The number if they said one ("EST-1007", "1042").' };
const customerParam = { type: 'string', description: 'Part of the customer name they said.' };

/* ---------- get_document ---------- */

export function getDocumentOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'get_document',
      description:
        'One estimate or invoice in full: its lines (service, quantity, unit, rate, amount), subtotal, discount, total, deposit, paid and balance, status and dates. Use for "what\x27s on the Smith estimate?", "read me invoice 1042", and before changing one.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['kind'],
        properties: { kind: kindParam, number: numberParam, customer: customerParam },
      },
    },
  };
}

/** What ProBot reads: amounts in the "1234.00 USD" form the price guard trusts; notes without phones or streets. */
export function documentSummary(doc: LoadedDoc) {
  const subtotal = doc.lines.reduce((sum, line) => sum + line.amount_cents, 0);
  const off = discountCents(subtotal, doc.discount);
  return {
    kind: doc.kind,
    number: doc.label,
    customer: doc.customer,
    status: STATUS_WORD[doc.status] ?? doc.status,
    ...(doc.date ? { date: doc.date } : {}),
    ...(doc.dueDate ? { [doc.kind === 'invoice' ? 'dueDate' : 'validUntil']: doc.dueDate } : {}),
    lines: doc.lines.map((line, index) => ({
      line: index + 1,
      service: lineName(line, index),
      ...(line.product_or_service && line.description ? { description: redactForModel(line.description) } : {}),
      quantity: line.qty,
      ...(line.unit ? { unit: line.unit } : {}),
      rate: usd(line.rate_cents),
      amount: usd(line.amount_cents),
    })),
    subtotal: usd(subtotal),
    ...(off > 0 ? { discount: usd(off) } : {}),
    total: usd(doc.totalCents),
    ...(doc.kind === 'estimate' && doc.depositCents > 0 ? { deposit: usd(doc.depositCents) } : {}),
    ...(doc.kind === 'invoice' ? { paid: usd(doc.paidCents), balance: usd(Math.max(0, doc.totalCents - doc.paidCents)) } : {}),
    ...(doc.note ? { note: redactForModel(doc.note.slice(0, 500)) } : {}),
  };
}

export async function runGetDocument(args: Record<string, unknown>, context: { userId: string }): Promise<ProToolResult> {
  const kind: DocKind = args.kind === 'invoice' ? 'invoice' : 'estimate';
  const doc = await findDoc(createServiceRoleClient(), context.userId, kind, args, null);
  if ('error' in doc) return { data: { error: doc.error }, isError: true };
  return { data: documentSummary(doc), isError: false };
}

/* ---------- edit_document ---------- */

export function editDocumentOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'edit_document',
      description:
        'Prepare changing an estimate or invoice that exists: a line\x27s price, quantity or name ("make the pavers 11 a foot", "it\x27s 450 square feet, not 400"), lines added ("add sealing at my usual price") or removed ("take off the haul away"), and an estimate\x27s deposit. Use only numbers they said, or their saved price when they ask for it. The pro must tap Confirm.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['kind'],
        properties: {
          kind: kindParam,
          number: numberParam,
          customer: customerParam,
          changes: {
            type: 'array',
            description: 'Lines to change.',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['line'],
              properties: {
                line: { type: 'string', description: 'Which line: words of its service ("pavers") or its number ("2").' },
                quantity: { type: 'number', description: 'New quantity, if said.' },
                rate: { type: 'number', description: 'New dollars per unit (or the new flat price), if said.' },
                service: { type: 'string', description: 'New name for the line, if they renamed it.' },
                description: { type: 'string', description: 'New details for the line, if said.' },
              },
            },
          },
          add: dictatedLineItemsParam('Lines to add.'),
          remove: { type: 'array', items: { type: 'string' }, description: 'Lines to take off: words of their service or their number.' },
          deposit_percent: { type: 'number', description: 'Estimates: the new deposit as a percent of the total.' },
          deposit_amount: { type: 'number', description: 'Estimates: the new deposit in dollars.' },
        },
      },
    },
  };
}

const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6,
  primera: 1, primero: 1, segunda: 2, segundo: 2, tercera: 3, tercero: 3, terceira: 3, terceiro: 3, cuarta: 4, cuarto: 4, quarta: 4, quarto: 4,
};
const LINE_STOP_WORDS = new Set(['the', 'line', 'one', 'item', 'for', 'of', 'la', 'el', 'linea', 'linha', 'a', 'o', 'de']);

/** Which line the pro meant: its number ("2", "line 2", "second", "last") or words of its name. */
export function findLine(lines: DocLine[], said: string): { index: number } | { error: string } {
  const plain = said.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const list = () => lines.map((line, index) => `${index + 1}. ${lineName(line, index)}`).join('; ');
  const numbered = plain.match(/^(?:the\s+)?(?:line\s*|linea\s*|linha\s*|#)?(\d{1,2})$/);
  const words = plain.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 2 && !LINE_STOP_WORDS.has(word));
  const ordinal = words.length === 1 ? ORDINALS[words[0]] : undefined;
  const last = words.length === 1 && /^(last|ultima|ultimo)$/.test(words[0]);
  if (numbered || ordinal || last) {
    const index = last ? lines.length - 1 : (numbered ? Number(numbered[1]) : ordinal!) - 1;
    if (index < 0 || index >= lines.length) return { error: `There is no line ${index + 1}. The lines: ${list()}. Ask which one.` };
    return { index };
  }
  if (words.length === 0) return { error: `Ask which line. The lines: ${list()}.` };
  const hits = lines
    .map((line, index) => ({ index, pool: `${line.product_or_service ?? ''} ${line.description ?? ''}`.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean) }))
    .filter(({ pool }) => words.every((word) => pool.some((real) => real.startsWith(word) || sameSound(word, real))));
  if (hits.length === 1) return { index: hits[0].index };
  if (hits.length === 0) return { error: `No line matches "${said}". The lines: ${list()}. Ask which one.` };
  return { error: `Several lines match "${said}": ${hits.map(({ index }) => `${index + 1}. ${lineName(lines[index], index)}`).join('; ')}. Ask which one.` };
}

/** Empty text as null: the estimate API takes no empty strings on a line. */
type LineText = { product_or_service: string | null; description: string | null; unit: string | null };
export function estimateLines<T extends LineText>(lines: T[]): Array<Omit<T, keyof LineText> & LineText> {
  const orNull = (value: string | null) => (value && value.trim() ? value.trim() : null);
  return lines.map((line) => ({ ...line, product_or_service: orNull(line.product_or_service), description: orNull(line.description), unit: orNull(line.unit) }));
}

export type DocumentEdit =
  | { ok: true; lines: DocLine[]; changes: string[]; subtotalCents: number; totalCents: number; depositCents: number | null }
  | { ok: false; error: string };

/**
 * The changes the pro asked for on the lines as saved (adds already priced). Each line is named
 * once; nothing said, a line left empty, or a total below what was paid or the deposit is a question.
 */
export function planDocumentEdit(doc: LoadedDoc, args: Record<string, unknown>, adds: Record<string, unknown>[]): DocumentEdit {
  const lines = doc.lines.map((line) => ({ ...line }));
  const changes: string[] = [];
  const touched = new Set<number>();
  const removed = new Set<number>();

  for (const raw of (Array.isArray(args.changes) ? args.changes : []).slice(0, 10)) {
    const change = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const said = text(change.line, 80);
    if (!said) return { ok: false, error: 'Ask which line to change.' };
    const found = findLine(doc.lines, said);
    if ('error' in found) return { ok: false, error: found.error };
    const index = found.index;
    const before = doc.lines[index];
    const name = lineName(before, index);
    if (touched.has(index)) return { ok: false, error: `"${name}" is named twice. Ask what to change on it.` };
    touched.add(index);
    const qty = num(change.quantity);
    const rate = num(change.rate);
    const service = text(change.service, 120);
    const description = text(change.description, 500);
    const hasQty = Number.isFinite(qty);
    const hasRate = Number.isFinite(rate);
    if (!hasQty && !hasRate && !service && !description) return { ok: false, error: `Ask what to change on "${name}": the price, the quantity or the name.` };
    if (hasQty && (qty <= 0 || qty > 1_000_000)) return { ok: false, error: `Ask how many for "${name}".` };
    if (hasRate && (rate < 0 || rate > 10_000_000)) return { ok: false, error: `Ask the price for "${name}".` };
    const after = { ...before };
    if (hasQty) after.qty = Math.round(qty * 100) / 100;
    if (hasRate) after.rate_cents = Math.round(rate * 100);
    if (hasQty || hasRate) after.amount_cents = Math.round(after.qty * after.rate_cents);
    if (service) after.product_or_service = service;
    if (description) after.description = description;
    const unit = before.unit ? ` ${before.unit}` : '';
    const per = before.unit ? ` per ${before.unit}` : '';
    const parts: string[] = [];
    if (hasQty && hasRate) parts.push(`${before.qty}${unit} × ${money(before.rate_cents)} → ${after.qty}${unit} × ${money(after.rate_cents)}`);
    else if (hasRate) parts.push(`${money(before.rate_cents)} → ${money(after.rate_cents)}${per}`);
    else if (hasQty) parts.push(`${before.qty} → ${after.qty}${unit}`);
    if (service && service !== name) parts.push(`renamed ${service}`);
    if (description) parts.push(`details "${description}"`);
    if (after.qty === before.qty && after.rate_cents === before.rate_cents && !service && !description) {
      return { ok: false, error: `"${name}" already has that. Ask what to change.` };
    }
    changes.push(`${name}: ${parts.join(', ')}`);
    lines[index] = after;
  }

  for (const raw of (Array.isArray(args.remove) ? args.remove : []).slice(0, 10)) {
    const said = text(raw, 80);
    if (!said) continue;
    const found = findLine(doc.lines, said);
    if ('error' in found) return { ok: false, error: found.error };
    const name = lineName(doc.lines[found.index], found.index);
    if (touched.has(found.index) || removed.has(found.index)) return { ok: false, error: `"${name}" is named twice. Ask what to do with it.` };
    removed.add(found.index);
    changes.push(`− ${name} (${money(doc.lines[found.index].amount_cents)})`);
  }

  let added: DocLine[] = [];
  if (adds.length) {
    const draft = dictatedInvoice({ items: adds });
    if ('error' in draft) return { ok: false, error: draft.error };
    added = draft.lineItems.map((line) => ({ ...line }));
    added.forEach((line, offset) => changes.push(`+ ${lineText(line, lines.length + offset)} = ${money(line.amount_cents)}`));
  }

  let depositCents: number | null = null;
  const percent = num(args.deposit_percent);
  const amount = num(args.deposit_amount);
  const depositSaid = Number.isFinite(percent) || Number.isFinite(amount);
  if (depositSaid && doc.kind === 'invoice') return { ok: false, error: 'An invoice has no deposit. Ask if they mean the estimate, or what to change on the invoice.' };

  const next = [...lines.filter((_, index) => !removed.has(index)), ...added];
  if (next.length === 0) return { ok: false, error: `That takes off every line. Ask if they want to delete the whole ${doc.kind} in the CRM instead.` };
  const subtotalCents = next.reduce((sum, line) => sum + line.amount_cents, 0);
  const totalCents = discountedTotalCents(subtotalCents, doc.discount);

  if (depositSaid) {
    if (Number.isFinite(percent) && (percent < 0 || percent > 100)) return { ok: false, error: 'A deposit is 0 to 100% of the total. Ask again.' };
    depositCents = Number.isFinite(percent) ? Math.round((totalCents * percent) / 100) : Math.round(amount * 100);
    if (depositCents < 0 || depositCents > totalCents) return { ok: false, error: `The deposit is more than the total (${money(totalCents)}). Ask again.` };
    if (depositCents !== doc.depositCents) changes.push(`Deposit: ${money(doc.depositCents)} → ${money(depositCents)}`);
    else depositCents = null;
  } else if (doc.kind === 'estimate' && doc.depositCents > totalCents) {
    return { ok: false, error: `The new total (${money(totalCents)}) is less than the deposit (${money(doc.depositCents)}). Ask what the deposit should be.` };
  }
  if (changes.length === 0) return { ok: false, error: `Ask what to change on ${doc.label}.` };
  if (doc.kind === 'invoice' && totalCents < doc.paidCents) {
    return { ok: false, error: `The new total (${money(totalCents)}) is less than the ${money(doc.paidCents)} already paid. Ask again.` };
  }
  return { ok: true, lines: next, changes, subtotalCents, totalCents, depositCents };
}

/** Estimates that can still change, and invoices (a sent one too, like QuickBooks; not paid or cancelled). */
const EDITABLE: Record<DocKind, string[]> = { estimate: ['draft', 'sent'], invoice: ['draft', 'sent', 'partial', 'overdue'] };

export function documentEditCard(doc: LoadedDoc, edit: Extract<DocumentEdit, { ok: true }>): ChatProAction {
  const shown = edit.changes.length <= 2 ? edit.changes : [edit.changes[0], `+ ${edit.changes.length - 1} more changes`];
  const after =
    doc.kind === 'estimate'
      ? doc.status === 'sent'
        ? 'The customer has the old version: send it again after.'
        : edit.depositCents === null && doc.depositCents > 0
          ? `Deposit stays ${money(doc.depositCents)}`
          : ''
      : doc.status !== 'draft'
        ? 'The customer sees the new total; send it again to email it.'
        : '';
  const estimate = doc.kind === 'estimate';
  return {
    kind: 'edit_document',
    title: `Change ${doc.kind} ${doc.label}?`,
    lines: [`${doc.customer} · ${STATUS_WORD[doc.status] ?? doc.status}`, ...shown, `Total ${money(doc.totalCents)} → ${money(edit.totalCents)}`, ...(after ? [after] : [])].slice(0, CARD_LINES),
    url: estimate ? `/api/crm/estimates/${doc.id}` : `/api/crm/invoices/${doc.id}`,
    method: estimate ? 'PUT' : 'PATCH',
    body: estimate
      ? { lineItems: estimateLines(edit.lines), ...(edit.depositCents !== null ? { depositCents: edit.depositCents } : {}) }
      : // With a discount the route works the total out again from the lines.
        { lineItems: edit.lines, amountCents: edit.subtotalCents },
    openUrl: estimate ? `/crm/estimates?id=${doc.id}` : `/crm/invoices/${doc.id}`,
    say: `Here are the changes to ${doc.kind} ${doc.label} for ${doc.customer}: the total goes from ${money(doc.totalCents)} to ${money(edit.totalCents)}. Tap Confirm to save them.`,
  };
}

export async function prepareEditDocument(args: Record<string, unknown>, context: { userId: string }): Promise<{ action: ChatProAction } | { error: string }> {
  const kind: DocKind = args.kind === 'invoice' ? 'invoice' : 'estimate';
  const db = createServiceRoleClient();
  const doc = await findDoc(db, context.userId, kind, args, null);
  if ('error' in doc) return { error: doc.error };
  if (!EDITABLE[kind].includes(doc.status)) {
    const why =
      doc.status === 'accepted'
        ? 'The customer already accepted it; ask if they want a new estimate instead (draft_estimate).'
        : doc.status === 'paid'
          ? 'It is paid in full; ask if they want a new invoice for the extra work instead.'
          : `It is ${STATUS_WORD[doc.status]?.toLowerCase() ?? doc.status}, so it cannot be changed from here.`;
    return { error: `${doc.kind === 'estimate' ? 'Estimate' : 'Invoice'} ${doc.label} for ${doc.customer}: ${why}` };
  }
  const priced = await withSavedPrices(db, context.userId, args.add);
  if ('error' in priced) return priced;
  const edit = planDocumentEdit(doc, args, priced.items);
  if (!edit.ok) return { error: edit.error };
  return { action: documentEditCard(doc, edit) };
}

/* ---------- mark_estimate ---------- */

export function markEstimateOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'mark_estimate',
      description:
        'Prepare marking an estimate accepted or declined when the customer answered in person, by phone or by text ("Smith said yes to the patio", "the Lees passed"). Accepting creates the deposit invoice if it has a deposit. The pro must tap Confirm.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['answer'],
        properties: { answer: { type: 'string', enum: ['accepted', 'declined'] }, number: numberParam, customer: customerParam },
      },
    },
  };
}

export function markEstimateCard(doc: LoadedDoc, answer: 'accepted' | 'declined'): { action: ChatProAction } | { error: string } {
  const name = `Estimate ${doc.label} for ${doc.customer}`;
  if (doc.status === answer) return { error: `${name} is already ${answer}. Tell them.` };
  if (doc.status === 'accepted' || doc.status === 'declined') return { error: `${name} was already ${doc.status}; it cannot be changed from here. Tell them.` };
  if (answer === 'declined' && doc.status === 'draft') {
    return { error: `${name} was never sent, so it cannot be marked declined. Ask if they want to delete the draft in the CRM instead.` };
  }
  const accepted = answer === 'accepted';
  return {
    action: {
      kind: 'mark_estimate',
      title: `Mark ${doc.label} ${answer}?`,
      lines: [
        `${doc.customer} · ${money(doc.totalCents)}`,
        accepted ? 'The customer said yes (in person, by phone or text).' : 'The customer said no.',
        ...(accepted && doc.depositCents > 0 ? [`Creates the deposit invoice for ${money(doc.depositCents)}.`] : []),
        ...(accepted ? ['Shows as approved on their Hub page; you can start the project next.'] : []),
      ],
      url: `/api/crm/estimates/${doc.id}`,
      method: 'PUT',
      body: { status: answer },
      openUrl: `/crm/estimates?id=${doc.id}`,
      say: accepted
        ? `Nice! Here's ${doc.label} for ${doc.customer}, ${money(doc.totalCents)}. Tap Confirm to mark it accepted${doc.depositCents > 0 ? ` and create the ${money(doc.depositCents)} deposit invoice` : ''}.`
        : `Here's ${doc.label} for ${doc.customer}. Tap Confirm to mark it declined.`,
    },
  };
}

export async function prepareMarkEstimate(args: Record<string, unknown>, context: { userId: string }): Promise<{ action: ChatProAction } | { error: string }> {
  const answer = args.answer === 'accepted' || args.answer === 'declined' ? args.answer : null;
  if (!answer) return { error: 'Ask if the customer accepted or declined it.' };
  // Waiting ones first: "Smith said yes" is about the estimate that is out.
  const db = createServiceRoleClient();
  const open = await findDoc(db, context.userId, 'estimate', args, ['draft', 'sent'], 'sent');
  if (!('error' in open)) return markEstimateCard(open, answer);
  if (!open.none) return { error: open.error };
  // None out: an accepted or declined one gets the right answer (already accepted...).
  const any = await findDoc(db, context.userId, 'estimate', args, null);
  if ('error' in any) return { error: any.none ? 'No estimate matches. Ask which one they mean.' : any.error };
  return markEstimateCard(any, answer);
}
