/**
 * ProBot and purchase orders (materials from suppliers), through the same routes as the PO screen:
 * - get_purchase_orders: "what's still on order?": open orders, what came in, what is still to come.
 * - order_materials: "order 10 bags of mulch from my supplier": a draft PO, priced from the last
 *   order of the same item when they say no price.
 * - send_purchase_order: email it to the supplier, or mark it ordered by phone.
 * - receive_order: "the mulch came in": what arrived goes in, with its Materials expense.
 * Supplier emails and delivery addresses never go to the model.
 */
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OpenAiTool } from '@/lib/agent/tools';
import type { ChatProAction } from '@/lib/types/chat';
// pro-tools lists these tools; both sides only call each other at run time.
import { resolveDay, sameSound, todayIn, usd, type ProToolResult } from '@/lib/agent/pro-tools';
import { matchJobs, pastDay, type JobRow } from '@/lib/agent/pro-money';
import { committedCents, lineTotalCents, OPEN_PO_STATUSES, type PoLine, type PoStatus } from '@/lib/crm/purchase-orders';
import { loadPoLines, PO_COLUMNS, type PoRow } from '@/lib/crm/purchase-orders-db';
import { contactDisplayName } from '@/lib/crm/contact-name';
import { redactForModel } from '@/lib/chat/probot-redact';
import type { CrmDb } from '@/lib/crm/crm-scope';

const MAX_ITEMS = 20;
const said = (value: unknown, max = 80) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const plainText = (raw: string) => raw.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const wordsOf = (raw: string, stop: Set<string>) =>
  plainText(raw)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 2 && !stop.has(word));
const money = (cents: number) => usd(Math.round(cents)) ?? '0.00 USD';
const dollars = (cents: number) => `$${(Math.round(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const qty = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 2 });
const db = () => createServiceRoleClient() as unknown as CrmDb;

/** "10 bags Mulch", "3 Pallets of pavers" (a unit "Each" is left out). */
export function itemText(quantity: number, unit: string, description: string): string {
  const measure = unit && unit.toLowerCase() !== 'each' ? `${qty(quantity)} ${unit}` : qty(quantity);
  return `${measure} ${description}`;
}

const STATUS_WORD: Record<PoStatus, string> = {
  draft: 'draft (not sent yet)',
  sent: 'sent',
  confirmed: 'confirmed by the supplier',
  partial: 'part of it came in',
  received: 'all received',
  closed: 'closed',
  cancelled: 'cancelled',
};

/* ---------- suppliers ---------- */

export interface Supplier {
  id: string;
  name: string;
  hasEmail: boolean;
}

/** The pro's contacts with the Supplier role (their own or the system one). */
async function loadSuppliers(client: CrmDb, ownerId: string): Promise<Supplier[]> {
  const { data: roles } = await client.from('pro_crm_roles').select('id').eq('slug', 'supplier').or(`owner_id.is.null,owner_id.eq.${ownerId}`);
  const roleIds = ((roles ?? []) as Array<{ id: string }>).map((row) => row.id);
  if (roleIds.length === 0) return [];
  const { data } = await client
    .from('pro_crm_customers')
    .select('id, first_name, last_name, display_name, company_name, email, pro_crm_contact_roles!inner(role_id)')
    .eq('owner_id', ownerId)
    .in('pro_crm_contact_roles.role_id', roleIds)
    .limit(300);
  return ((data ?? []) as Array<{ id: string; email: string | null } & Parameters<typeof contactDisplayName>[0]>).map((row) => ({
    id: row.id,
    name: contactDisplayName(row),
    hasEmail: Boolean(row.email && row.email.includes('@')),
  }));
}

const NAME_STOP_WORDS = new Set(['my', 'the', 'supplier', 'from', 'at', 'de', 'del', 'la', 'el', 'do', 'da', 'proveedor', 'fornecedor']);

/** Names with every word said (sounding the same or starting it). */
export function matchNames<T extends { name: string }>(list: T[], words: string): T[] {
  const wanted = wordsOf(words, NAME_STOP_WORDS);
  if (wanted.length === 0) return list;
  return list.filter((item) => {
    const pool = plainText(item.name).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return wanted.every((word) => pool.some((real) => real.startsWith(word) || sameSound(word, real)));
  });
}

/** The supplier they named, or their only one. */
export function pickSupplier(suppliers: Supplier[], words: string): Supplier | { error: string } {
  if (suppliers.length === 0) return { error: 'They have no suppliers yet: a supplier is a contact with the Supplier role (Contacts in the CRM). Tell them to add one, then ask again.' };
  const list = (items: Supplier[]) => items.slice(0, 6).map((item) => item.name).join('; ');
  const found = matchNames(suppliers, words);
  if (found.length === 1) return found[0];
  if (found.length === 0) return { error: `No supplier matches "${words}". Their suppliers: ${list(suppliers)}. Ask which one.` };
  return { error: `${words && wordsOf(words, NAME_STOP_WORDS).length ? 'Several suppliers match' : 'They have several suppliers'}: ${list(found)}. Ask which one.` };
}

/* ---------- reading ---------- */

export interface PoFound {
  row: PoRow;
  lines: PoLine[];
  supplier: Supplier | null;
  job: string | null;
}

async function loadOrders(client: CrmDb, ownerId: string, statuses: PoStatus[] | null): Promise<PoFound[]> {
  let query = client.from('pro_crm_purchase_orders').select(PO_COLUMNS).eq('owner_id', ownerId);
  if (statuses) query = query.in('status', statuses);
  const { data } = await query.order('order_date', { ascending: false }).order('created_at', { ascending: false }).limit(100);
  const rows = (data ?? []) as PoRow[];
  if (rows.length === 0) return [];
  const projectIds = [...new Set(rows.map((row) => row.project_id).filter(Boolean))] as string[];
  const [lines, suppliers, projects] = await Promise.all([
    loadPoLines(client, ownerId, rows.map((row) => row.id)),
    loadSuppliers(client, ownerId),
    projectIds.length ? client.from('pro_crm_projects').select('id, name').eq('owner_id', ownerId).in('id', projectIds) : Promise.resolve({ data: [] }),
  ]);
  const supplierIds = [...new Set(rows.map((row) => row.supplier_id).filter((id): id is string => Boolean(id) && !suppliers.some((item) => item.id === id)))];
  // A PO's supplier may have lost the Supplier role since: still name it.
  const others = supplierIds.length
    ? ((await client.from('pro_crm_customers').select('id, first_name, last_name, display_name, company_name, email').eq('owner_id', ownerId).in('id', supplierIds)).data ?? [])
    : [];
  const supplierById = new Map<string, Supplier>(suppliers.map((item) => [item.id, item]));
  for (const row of others as Array<{ id: string; email: string | null } & Parameters<typeof contactDisplayName>[0]>) {
    supplierById.set(row.id, { id: row.id, name: contactDisplayName(row), hasEmail: Boolean(row.email && row.email.includes('@')) });
  }
  const projectName = new Map(((projects.data ?? []) as Array<{ id: string; name: string }>).map((row) => [row.id, row.name]));
  return rows.map((row) => ({
    row,
    lines: lines.get(row.id) ?? [],
    supplier: row.supplier_id ? supplierById.get(row.supplier_id) ?? null : null,
    job: row.project_id ? projectName.get(row.project_id) ?? null : null,
  }));
}

const ORDER_STOP_WORDS = new Set(['the', 'order', 'po', 'purchase', 'from', 'my', 'for', 'of', 'el', 'la', 'de', 'do', 'da', 'pedido', 'orden']);

/** Orders matching a number they said ("12", "PO-0012") and words of the supplier, job or an item. */
export function matchOrders(orders: PoFound[], number: string, words: string): PoFound[] {
  const digits = number.replace(/\D/g, '').replace(/^0+/, '');
  const wanted = wordsOf(words, ORDER_STOP_WORDS);
  return orders.filter((order) => {
    if (digits && order.row.po_number.replace(/\D/g, '').replace(/^0+/, '') !== digits) return false;
    if (wanted.length === 0) return true;
    const pool = plainText([order.supplier?.name, order.job, ...order.lines.map((line) => line.description)].filter(Boolean).join(' '))
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
    return wanted.every((word) => pool.some((real) => real.startsWith(word) || sameSound(word, real)));
  });
}

export function orderSummary(order: PoFound) {
  const { row, lines } = order;
  return {
    number: row.po_number,
    supplier: order.supplier?.name ?? null,
    ...(order.job ? { job: order.job } : {}),
    status: STATUS_WORD[row.status] ?? row.status,
    ordered: row.order_date,
    ...(row.needed_by ? { neededBy: row.needed_by } : {}),
    items: lines.map((line) => ({
      item: redactForModel(line.description).slice(0, 120),
      ordered: `${qty(line.quantity)} ${line.unit}`,
      ...(line.receivedQty > 0 ? { received: qty(line.receivedQty) } : {}),
      ...(OPEN_PO_STATUSES.includes(row.status) && line.receivedQty < line.quantity ? { stillToCome: qty(line.quantity - line.receivedQty) } : {}),
      price: line.unitPriceCents > 0 ? money(line.unitPriceCents) : 'no price',
    })),
    total: money(Number(row.total_cents)),
    ...(OPEN_PO_STATUSES.includes(row.status) ? { stillToComeValue: money(committedCents(row.status, lines)) } : {}),
    ...(row.notes ? { note: redactForModel(row.notes).slice(0, 200) } : {}),
  };
}

export function getPurchaseOrdersOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'get_purchase_orders',
      description:
        'Purchase orders to suppliers: by default the open ones (drafts, sent, part received) with each item ordered, received and still to come. Use for "what\x27s still on order?", "did the pavers come in?", "what did I order from Home Depot?", "orders for the Lee patio".',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          which: { type: 'string', enum: ['open', 'all'], description: 'open (default) or all, received and closed included.' },
          number: { type: 'string', description: 'A PO number they said.' },
          search: { type: 'string', description: 'Words of the supplier, the job or an item.' },
        },
      },
    },
  };
}

export async function runGetPurchaseOrders(args: Record<string, unknown>, context: { userId: string }): Promise<ProToolResult> {
  const open = args.which !== 'all';
  const orders = await loadOrders(db(), context.userId, open ? ['draft', ...OPEN_PO_STATUSES] : null);
  const found = matchOrders(orders, said(args.number, 20), said(args.search));
  return {
    data: {
      showing: open ? 'open orders (drafts, sent, part received)' : 'all orders',
      count: found.length,
      ...(found.length ? { stillToComeValue: money(found.reduce((sum, order) => sum + committedCents(order.row.status, order.lines), 0)) } : {}),
      orders: found.slice(0, 12).map(orderSummary),
      ...(found.length > 12 ? { notListed: found.length - 12 } : {}),
      ...(found.length === 0 ? { note: open ? 'Nothing open matches. With which: "all", received and closed orders show too.' : 'No purchase order matches.' } : {}),
    },
    isError: false,
  };
}

/* ---------- order_materials ---------- */

export function orderMaterialsOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'order_materials',
      description:
        'Prepare a purchase order to a supplier, saved as a draft: "order 10 bags of mulch from my supplier", "get 3 pallets of pavers from SiteOne for the Lee patio, needed by Friday". With no price said, the price of their last order of the item is used, or none. Prepares a card the pro confirms; then send_purchase_order sends it.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['items'],
        properties: {
          supplier: { type: 'string', description: 'The supplier as they said it. Leave out for "my supplier".' },
          job: { type: 'string', description: 'The project it is for, if they said one.' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['item', 'quantity'],
              properties: {
                item: { type: 'string', description: 'What to order, in their words ("mulch", "2x4 lumber 8 ft").' },
                quantity: { type: 'number' },
                unit: { type: 'string', description: 'The unit if they said one: bags, pallets, yards, tons, ft. Leave out for "each".' },
                price: { type: 'number', description: 'Price per unit in dollars, only if they said it.' },
              },
            },
          },
          needed_by: { type: 'string', description: 'When they need it, as they said it ("friday", "the 15th").' },
          note: { type: 'string', description: 'A note for the supplier, if they said one.' },
        },
      },
    },
  };
}

export interface OrderItem {
  description: string;
  quantity: number;
  unit: string;
  unitPriceCents: number;
  /** Where the price came from. */
  priced: 'said' | 'last order' | 'none';
}

/** The last price paid for an item: the newest line whose words cover what they said. */
export function lastPrice(history: Array<{ description: string; unitPriceCents: number }>, item: string): number | null {
  const wanted = wordsOf(item, ORDER_STOP_WORDS);
  if (wanted.length === 0) return null;
  const exact = history.find((line) => plainText(line.description) === plainText(item) && line.unitPriceCents > 0);
  if (exact) return exact.unitPriceCents;
  const close = history.find((line) => {
    const pool = wordsOf(line.description, ORDER_STOP_WORDS);
    return line.unitPriceCents > 0 && wanted.every((word) => pool.some((real) => real.startsWith(word) || real === `${word}s` || sameSound(word, real)));
  });
  return close?.unitPriceCents ?? null;
}

export function orderItems(raw: unknown, history: Array<{ description: string; unitPriceCents: number }>): { items: OrderItem[] } | { error: string } {
  const list = Array.isArray(raw) ? raw : [];
  if (list.length === 0) return { error: 'Ask what to order and how much.' };
  if (list.length > MAX_ITEMS) return { error: `That is more than ${MAX_ITEMS} items. Ask them to order in two parts.` };
  const items: OrderItem[] = [];
  for (const entry of list) {
    const item = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const description = said(item.item, 300);
    const quantity = Math.round(Number(item.quantity) * 100) / 100;
    if (!description) return { error: 'Ask what each item is.' };
    if (!Number.isFinite(quantity) || quantity <= 0) return { error: `Ask how much ${description} to order.` };
    const price = Number(item.price);
    const unit = said(item.unit, 40) || 'Each';
    if (Number.isFinite(price) && price > 0) {
      items.push({ description, quantity, unit, unitPriceCents: Math.round(price * 100), priced: 'said' });
      continue;
    }
    const last = lastPrice(history, description);
    items.push({ description, quantity, unit, unitPriceCents: last ?? 0, priced: last ? 'last order' : 'none' });
  }
  return { items };
}

function itemLine(item: OrderItem): string {
  const what = itemText(item.quantity, item.unit, item.description);
  if (item.priced === 'none') return `${what} (no price yet)`;
  return `${what} × ${dollars(item.unitPriceCents)}${item.priced === 'last order' ? ' (last order)' : ''} = ${dollars(lineTotalCents(item))}`;
}

export function orderCard(
  supplier: Supplier,
  job: { id: string; name: string } | null,
  items: OrderItem[],
  neededBy: string | null,
  note: string
): ChatProAction {
  const totalCents = items.reduce((sum, item) => sum + lineTotalCents(item), 0);
  const unpriced = items.some((item) => item.priced === 'none');
  return {
    kind: 'order_materials',
    title: `Draft a purchase order for ${supplier.name}?`,
    lines: [
      ...(job || neededBy ? [[job ? `For ${job.name}` : null, neededBy ? `Needed by ${new Date(`${neededBy}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })}` : null].filter(Boolean).join(' · ')] : []),
      ...items.slice(0, 3).map(itemLine),
      ...(items.length > 3 ? [`+ ${items.length - 3} more items`] : []),
      ...(totalCents > 0 ? [`Total ${dollars(totalCents)}${unpriced ? ' (some items have no price yet)' : ''}`] : []),
      'Saved as a draft: nothing goes to the supplier until it is sent.',
    ],
    url: '/api/crm/purchase-orders',
    body: {
      supplierId: supplier.id,
      projectId: job?.id ?? null,
      neededBy,
      notes: note || null,
      lines: items.map((item) => ({ description: item.description, quantity: item.quantity, unit: item.unit, unitPriceCents: item.unitPriceCents, materialId: null })),
    },
    openUrl: '/crm/purchase-orders?po={id}',
    say: `Here's the order for ${supplier.name}. Tap Confirm to save it as a draft; then I can send it.`,
  };
}

async function priceHistory(client: CrmDb, ownerId: string, supplierId: string): Promise<Array<{ description: string; unitPriceCents: number }>> {
  const { data: orders } = await client
    .from('pro_crm_purchase_orders')
    .select('id, supplier_id')
    .eq('owner_id', ownerId)
    .neq('status', 'cancelled')
    .order('order_date', { ascending: false })
    .limit(60);
  const rows = (orders ?? []) as Array<{ id: string; supplier_id: string | null }>;
  // This supplier's orders first, then the others.
  const ids = [...rows.filter((row) => row.supplier_id === supplierId), ...rows.filter((row) => row.supplier_id !== supplierId)].map((row) => row.id);
  const lines = await loadPoLines(client, ownerId, ids);
  return ids.flatMap((id) => (lines.get(id) ?? []).map((line) => ({ description: line.description, unitPriceCents: line.unitPriceCents })));
}

export async function prepareOrderMaterials(
  args: Record<string, unknown>,
  context: { userId: string; timeZone: string }
): Promise<{ action: ChatProAction } | { error: string }> {
  const client = db();
  const supplier = pickSupplier(await loadSuppliers(client, context.userId), said(args.supplier));
  if ('error' in supplier) return supplier;
  const today = todayIn(context.timeZone);
  const neededSaid = said(args.needed_by, 40);
  const neededBy = neededSaid ? resolveDay(neededSaid, today) : null;
  if (neededSaid && !neededBy) return { error: `Ask which day they need it by ("${neededSaid}" is not clear).` };

  let job: { id: string; name: string } | null = null;
  const jobSaid = said(args.job);
  if (jobSaid) {
    const { data } = await client
      .from('pro_crm_projects')
      .select('id, name, status')
      .eq('owner_id', context.userId)
      .not('status', 'in', '(completed,cancelled)')
      .limit(300);
    const projects: JobRow[] = ((data ?? []) as Array<{ id: string; name: string; status: string }>).map((row) => ({ key: `project:${row.id}`, name: row.name, customer: null, status: row.status }));
    const found = matchJobs(projects, jobSaid);
    if (found.length === 0) return { error: `No open project matches "${jobSaid}". Ask which project, or order it without one.` };
    if (found.length > 1) return { error: `Several projects match: ${found.slice(0, 5).map((row) => row.name).join('; ')}. Ask which one.` };
    job = { id: found[0].key.slice('project:'.length), name: found[0].name };
  }

  const items = orderItems(args.items, await priceHistory(client, context.userId, supplier.id));
  if ('error' in items) return items;
  return { action: orderCard(supplier, job, items.items, neededBy, said(args.note, 2000)) };
}

/* ---------- send_purchase_order ---------- */

export function sendPurchaseOrderOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'send_purchase_order',
      description:
        'Send a purchase order: email it to the supplier with a link to confirm it, or mark it ordered when they ordered by phone or in person. With no number said, their draft (the one just made) is used. Prepares a card the pro confirms.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['how'],
        properties: {
          how: { type: 'string', enum: ['email', 'phone'], description: 'email = email it; phone = they already ordered it (by phone or at the store), just mark it sent.' },
          number: { type: 'string', description: 'The PO number, if they said one.' },
          supplier: { type: 'string', description: 'The supplier, if they said one.' },
        },
      },
    },
  };
}

const orderLabel = (order: PoFound) => `${order.row.po_number} (${[order.supplier?.name ?? 'no supplier', STATUS_WORD[order.row.status]].join(', ')})`;

function orderItemsLines(order: PoFound): string[] {
  return [
    ...order.lines.slice(0, 3).map((line) => itemText(line.quantity, line.unit, line.description)),
    ...(order.lines.length > 3 ? [`+ ${order.lines.length - 3} more items`] : []),
  ];
}

export function sendOrderCard(order: PoFound, how: 'email' | 'phone'): { action: ChatProAction } | { error: string } {
  const { row } = order;
  if (row.status === 'cancelled' || row.status === 'closed') return { error: `${row.po_number} is ${row.status}. Tell them.` };
  if (order.lines.length === 0) return { error: `${row.po_number} has no items yet. Ask what to order.` };
  const supplier = order.supplier?.name ?? 'the supplier';
  if (how === 'email' && !order.supplier?.hasEmail) {
    return { error: `There is no email for ${supplier} in their contacts. Ask them to add it in Contacts, or if they ordered by phone (then it is just marked sent).` };
  }
  if (how === 'phone' && row.status !== 'draft') return { error: `${row.po_number} is already ${STATUS_WORD[row.status]}. Tell them.` };
  const total = Number(row.total_cents);
  return {
    action: {
      kind: 'send_purchase_order',
      title: how === 'email' ? `Email ${row.po_number} to ${supplier}?` : `Mark ${row.po_number} ordered?`,
      lines: [
        `${supplier}${order.job ? ` · ${order.job}` : ''}`,
        ...orderItemsLines(order),
        ...(total > 0 ? [`Total ${dollars(total)}`] : []),
        how === 'email'
          ? row.status === 'draft'
            ? `Emails ${supplier} the order, with a link to confirm it.`
            : `Emails ${supplier} the order again.`
          : 'Ordered by phone or in person: nothing is emailed.',
      ],
      url: `/api/crm/purchase-orders/${row.id}/send`,
      body: { emailIt: how === 'email' },
      openUrl: `/crm/purchase-orders?po=${row.id}`,
      say: how === 'email' ? `Ready to email ${row.po_number} to ${supplier}. Tap Confirm to send it.` : `Tap Confirm to mark ${row.po_number} as ordered.`,
    },
  };
}

/** One order from a number, words, or the only candidate; drafts first when nothing was said. */
async function findOrder(
  client: CrmDb,
  ownerId: string,
  args: Record<string, unknown>,
  statuses: PoStatus[],
  what: string
): Promise<PoFound | { error: string }> {
  const number = said(args.number, 20);
  const words = [said(args.supplier), said(args.search)].filter(Boolean).join(' ');
  const all = await loadOrders(client, ownerId, null);
  const candidates = all.filter((order) => statuses.includes(order.row.status));
  const found = matchOrders(candidates, number, words);
  if (found.length === 1) return found[0];
  if (found.length > 1) return { error: `Several orders ${what}: ${found.slice(0, 5).map(orderLabel).join('; ')}. Ask which one.` };
  const elsewhere = matchOrders(all, number, words);
  if ((number || words) && elsewhere.length > 0) return { error: `The matching orders: ${elsewhere.slice(0, 3).map(orderLabel).join('; ')}. None is ${what}. Tell them, with its status.` };
  return { error: `No purchase order ${what}${number ? ` with number ${number}` : ''}${words ? ` for "${words}"` : ''}. Ask which one.` };
}

export async function prepareSendPurchaseOrder(
  args: Record<string, unknown>,
  context: { userId: string }
): Promise<{ action: ChatProAction } | { error: string }> {
  const how = args.how === 'email' || args.how === 'phone' ? args.how : null;
  if (!how) return { error: 'Ask whether to email it to the supplier or if they already ordered it by phone.' };
  const order = await findOrder(db(), context.userId, args, how === 'email' ? ['draft', 'sent', 'confirmed'] : ['draft'], how === 'email' ? 'to send' : 'in draft');
  if ('error' in order) return order;
  return sendOrderCard(order, how);
}

/* ---------- receive_order ---------- */

export function receiveOrderOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'receive_order',
      description:
        'Mark what came in on a purchase order: "the mulch came in", "PO 12 arrived", "only 6 of the 10 bags came". Everything still to come by default, or the items and amounts they said. It also records the Materials expense for what arrived. Prepares a card the pro confirms.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          number: { type: 'string', description: 'The PO number, if they said one.' },
          search: { type: 'string', description: 'Words of the supplier, job or an item ("mulch", "SiteOne").' },
          items: {
            type: 'array',
            description: 'Only when part of it came: each item and how much arrived.',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['item', 'quantity'],
              properties: { item: { type: 'string' }, quantity: { type: 'number' } },
            },
          },
          day: { type: 'string', description: 'When it came, if not today ("yesterday").' },
        },
      },
    },
  };
}

export interface Receipt {
  lineId: string;
  quantity: number;
  line: PoLine;
}

/** What arrived: everything still to come, or the items and amounts they said. */
export function planArrival(order: PoFound, raw: unknown): { receipt: Receipt[] } | { error: string } {
  const open = order.lines.filter((line) => line.quantity - line.receivedQty > 0);
  if (open.length === 0) return { error: `Everything on ${order.row.po_number} is already in. Tell them.` };
  const told = Array.isArray(raw) ? raw : [];
  if (told.length === 0) {
    return { receipt: open.map((line) => ({ lineId: line.id, quantity: Math.round((line.quantity - line.receivedQty) * 100) / 100, line })) };
  }
  const receipt: Receipt[] = [];
  for (const entry of told) {
    const item = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const words = said(item.item, 120);
    const quantity = Math.round(Number(item.quantity) * 100) / 100;
    const matches = open.filter((line) => matchNames([{ name: line.description }], words).length === 1);
    if (matches.length === 0) return { error: `"${words}" is not still to come on ${order.row.po_number}. Still to come: ${open.map((line) => line.description).join('; ')}. Ask which item.` };
    if (matches.length > 1) return { error: `Several items match "${words}": ${matches.map((line) => line.description).join('; ')}. Ask which one.` };
    if (!Number.isFinite(quantity) || quantity <= 0) return { error: `Ask how much ${matches[0].description} came.` };
    if (receipt.some((row) => row.lineId === matches[0].id)) return { error: `${matches[0].description} was named twice. Ask how much came.` };
    receipt.push({ lineId: matches[0].id, quantity, line: matches[0] });
  }
  return { receipt };
}

export function receiveCard(order: PoFound, receipt: Receipt[], day: string, today: string): ChatProAction {
  const costCents = receipt.reduce((sum, row) => sum + Math.round(row.quantity * row.line.unitPriceCents), 0);
  const left = order.lines.filter((line) => {
    const got = receipt.find((row) => row.lineId === line.id)?.quantity ?? 0;
    return line.receivedQty + got < line.quantity;
  });
  const supplier = order.supplier?.name ?? 'No supplier';
  return {
    kind: 'receive_order',
    title: `Mark ${order.row.po_number} received?`,
    lines: [
      `${supplier}${order.job ? ` · ${order.job}` : ''}${day === today ? '' : ` · came ${day}`}`,
      ...receipt.slice(0, 3).map((row) => itemText(row.quantity, row.line.unit, row.line.description)),
      ...(receipt.length > 3 ? [`+ ${receipt.length - 3} more items`] : []),
      ...(costCents > 0 ? [`Adds a ${dollars(costCents)} Materials expense${order.job ? ` to ${order.job}` : ''}.`] : []),
      ...(left.length ? [`Still to come after this: ${left.map((line) => line.description).slice(0, 3).join(', ')}${left.length > 3 ? '…' : ''}`] : []),
    ],
    url: `/api/crm/purchase-orders/${order.row.id}/receive`,
    body: { receivedOn: day, lines: receipt.map((row) => ({ lineId: row.lineId, quantity: row.quantity })) },
    openUrl: `/crm/purchase-orders?po=${order.row.id}`,
    say: `Here's what came in on ${order.row.po_number}. Tap Confirm to record it.`,
  };
}

export async function prepareReceiveOrder(
  args: Record<string, unknown>,
  context: { userId: string; timeZone: string }
): Promise<{ action: ChatProAction } | { error: string }> {
  const today = todayIn(context.timeZone);
  const daySaid = said(args.day, 40);
  const day = daySaid ? pastDay(daySaid, today) : today;
  if (!day) return { error: `Ask which day it came ("${daySaid}" is not clear).` };
  const order = await findOrder(db(), context.userId, args, [...OPEN_PO_STATUSES], 'waiting for a delivery');
  if ('error' in order) {
    return /draft/.test(order.error) ? { error: `${order.error} A draft has to be sent (or marked ordered by phone) before goods come in.` } : order;
  }
  const arrival = planArrival(order, args.items);
  if ('error' in arrival) return arrival;
  return { action: receiveCard(order, arrival.receipt, day, today) };
}
