/**
 * ProBot and the pro's money for any period, and one job's profit. The numbers come from the same
 * code as the Reports screen's profit and loss and a job's financials (lib/crm/job-financials-db):
 * - get_money: "how much did I make last month?": payments received, invoiced, job costs, overhead, profit.
 * - get_job_profit: "did I make money on the Lee patio?": price, invoiced, paid, costs, profit, margin.
 * - get_expenses: "what did I spend at Home Depot this month?": total, by category, and the list.
 * Dates are worked out here, never by the model. Amounts go out as "1234.00 USD" (the price guard).
 */
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OpenAiTool } from '@/lib/agent/tools';
// pro-tools lists these tools; both sides only call each other at run time.
import { customerNames, customersNamed, resolveDay, sameSound, todayIn, usd, type ProToolResult } from '@/lib/agent/pro-tools';
import { jobFinancialsFrom, loadOwnerJobData, profitAndLoss, type JobKey } from '@/lib/crm/job-financials-db';
import { COST_BUCKET_LABELS, type CostBucket } from '@/lib/crm/job-financials';
import { addDaysToDateKey } from '@/lib/booking/businessHours';
import { redactForModel } from '@/lib/chat/probot-redact';

type Db = ReturnType<typeof createServiceRoleClient>;

const money = (cents: number) => usd(Math.round(cents)) ?? '0.00 USD';
const said = (value: unknown, max = 40) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const plainText = (raw: string) => raw.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ---------- periods ---------- */

export const PERIODS = ['this_week', 'last_week', 'this_month', 'last_month', 'this_quarter', 'last_quarter', 'this_year', 'last_year'] as const;

export interface Period {
  from: string;
  to: string;
  /** "November 2026", "this month so far (Dec 1 – Dec 6, 2026)". */
  label: string;
}

const MONTH_PREFIX: Array<[RegExp, number]> = [
  [/^(jan|ene)/, 1], [/^(feb|fev)/, 2], [/^mar/, 3], [/^(apr|abr)/, 4], [/^(may|mai)/, 5], [/^jun/, 6],
  [/^jul/, 7], [/^(aug|ago)/, 8], [/^(sep|set)/, 9], [/^(oct|out)/, 10], [/^nov/, 11], [/^(dec|dic|dez)/, 12],
];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pad = (value: number) => String(value).padStart(2, '0');
const lastDayOf = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const monthRange = (year: number, month: number) => ({ from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(lastDayOf(year, month))}` });
const shortDay = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const span = (from: string, to: string) => `${shortDay(from)} – ${shortDay(to)}, ${to.slice(0, 4)}`;
const weekdayOf = (key: string) => (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday

const WEEKDAY_SAID = /^(last |this |el |la |o |a )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|lunes|martes|miercoles|jueves|viernes|sabado|domingo|segunda|terca|quarta|quinta|sexta)(-feira)?$/;
const DAY_OF_MONTH_SAID = /^(the\s+|el\s+|dia\s+|o\s+dia\s+)?\d{1,2}(st|nd|rd|th)?$/;

/** A day they said, in the past: "monday" is the last one, "the 15th" the last 15th, "march 3" the last March 3. */
export function pastDay(raw: string, today: string): string | null {
  const plain = plainText(raw);
  const day = resolveDay(plain.replace(/^last\s+/, ''), today);
  if (!day || day <= today) return day;
  if (WEEKDAY_SAID.test(plain)) return addDaysToDateKey(day, -7);
  const [year, month, date] = day.split('-').map(Number);
  if (DAY_OF_MONTH_SAID.test(plain)) {
    const [y, m] = month === 1 ? [year - 1, 12] : [year, month - 1];
    return date <= lastDayOf(y, m) ? `${y}-${pad(m)}-${pad(date)}` : null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(plain)) return day;
  return date <= lastDayOf(year - 1, month) ? `${year - 1}-${pad(month)}-${pad(date)}` : null;
}

/** "november", "nov 2025", "2026-11", "11/2026": the month, the latest one that started when no year is said. */
export function monthSaid(raw: string, today: string): { year: number; month: number } | null {
  const plain = plainText(raw);
  const [thisYear, thisMonth] = today.split('-').map(Number);
  const dashed = plain.match(/^(\d{4})-(\d{1,2})$/);
  const slashed = plain.match(/^(\d{1,2})\/(\d{4})$/);
  if (dashed || slashed) {
    const year = Number(dashed ? dashed[1] : slashed![2]);
    const month = Number(dashed ? dashed[2] : slashed![1]);
    return month >= 1 && month <= 12 ? { year, month } : null;
  }
  const word = plain.split(/[\s,]+/).find((part) => MONTH_PREFIX.some(([pattern]) => pattern.test(part)));
  if (!word) return null;
  const month = MONTH_PREFIX.find(([pattern]) => pattern.test(word))![1];
  const yearSaid = plain.match(/\b(20\d{2})\b/);
  // "last march" said in March is a year ago; otherwise the latest one that started.
  const lastOne = /\b(last|pasado|passado)\b/.test(plain) && month === thisMonth;
  const year = yearSaid ? Number(yearSaid[1]) : month <= thisMonth && !lastOne ? thisYear : thisYear - 1;
  return { year, month };
}

/** The period the pro asked about (a named one, a month, or from one day to another); this month when nothing was said. */
export function resolvePeriod(args: Record<string, unknown>, today: string): Period | { error: string } {
  const fromSaid = said(args.from_day);
  const toSaid = said(args.to_day);
  const monthText = said(args.month);
  const soFar = (period: Period) => (period.to >= today ? { ...period, to: today, label: `${period.label} so far (${span(period.from, today)})` } : period);

  if (fromSaid || toSaid) {
    if (!fromSaid) return { error: 'Ask from which day.' };
    const from = pastDay(fromSaid, today);
    if (!from) return { error: `Ask which day they meant by "${fromSaid}".` };
    const to = toSaid ? pastDay(toSaid, today) : today;
    if (!to) return { error: `Ask which day they meant by "${toSaid}".` };
    const end = to > today ? today : to;
    if (from > end) return { error: 'The first day is after the last one. Ask for the days again.' };
    return { from, to: end, label: span(from, end) };
  }
  if (monthText) {
    const found = monthSaid(monthText, today);
    if (!found) return { error: `Ask which month they meant by "${monthText}".` };
    const range = monthRange(found.year, found.month);
    if (range.from > today) return { error: `${MONTH_NAMES[found.month - 1]} ${found.year} has not started yet. Ask which month they meant.` };
    return soFar({ ...range, label: `${MONTH_NAMES[found.month - 1]} ${found.year}` });
  }

  const [year, month] = today.split('-').map(Number);
  const quarter = Math.floor((month - 1) / 3);
  switch (args.period) {
    case 'this_week': {
      const monday = addDaysToDateKey(today, -weekdayOf(today));
      return soFar({ from: monday, to: addDaysToDateKey(monday, 6), label: 'This week' });
    }
    case 'last_week': {
      const monday = addDaysToDateKey(today, -weekdayOf(today) - 7);
      const sunday = addDaysToDateKey(monday, 6);
      return { from: monday, to: sunday, label: `Last week (${span(monday, sunday)})` };
    }
    case 'last_month': {
      const [y, m] = month === 1 ? [year - 1, 12] : [year, month - 1];
      return { ...monthRange(y, m), label: `${MONTH_NAMES[m - 1]} ${y}` };
    }
    case 'this_quarter': {
      const first = quarter * 3 + 1;
      return soFar({ from: monthRange(year, first).from, to: monthRange(year, first + 2).to, label: `Q${quarter + 1} ${year}` });
    }
    case 'last_quarter': {
      const [y, q] = quarter === 0 ? [year - 1, 3] : [year, quarter - 1];
      return { from: monthRange(y, q * 3 + 1).from, to: monthRange(y, q * 3 + 3).to, label: `Q${q + 1} ${y}` };
    }
    case 'this_year':
      return soFar({ from: `${year}-01-01`, to: `${year}-12-31`, label: `${year}` });
    case 'last_year':
      return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31`, label: `${year - 1}` };
    default:
      return soFar({ ...monthRange(year, month), label: `${MONTH_NAMES[month - 1]} ${year}` });
  }
}

const periodParams = {
  period: { type: 'string', enum: [...PERIODS], description: 'A named period. Leave out when they said a month or days. Default: this month.' },
  month: { type: 'string', description: 'A month they named: "november", "march 2025".' },
  from_day: { type: 'string', description: 'First day of a period they said ("since monday", "from the 1st", "march 3").' },
  to_day: { type: 'string', description: 'Last day of that period. Default: today.' },
};

const costsByType = (costs: Record<string, number>) =>
  Object.fromEntries(
    Object.entries(costs)
      .filter(([, cents]) => cents > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([bucket, cents]) => [COST_BUCKET_LABELS[bucket as CostBucket] ?? bucket, money(cents)])
  );
const percent = (value: number | null) => (value === null ? null : `${value}%`);

/* ---------- get_money ---------- */

export function getMoneyOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'get_money',
      description:
        'The business\x27s money for any period: payments received, invoiced, job costs by type, overhead, profit and margin, and the jobs that brought in the most (the Reports profit and loss). Use for "how much did I make last month?", "how was November?", "profit this quarter", "what did I bring in this week?", "this year so far". For taxes use get_tax_summary.',
      parameters: { type: 'object', additionalProperties: false, properties: periodParams },
    },
  };
}

export async function runGetMoney(args: Record<string, unknown>, context: { userId: string; timeZone: string }): Promise<ProToolResult> {
  const today = todayIn(context.timeZone);
  const period = resolvePeriod(args, today);
  if ('error' in period) return { data: { error: period.error }, isError: true };
  const db = createServiceRoleClient();
  const [data, payments] = await Promise.all([
    loadOwnerJobData(db, context.userId, { range: { from: period.from, to: period.to }, today }),
    db
      .from('pro_crm_invoice_payments')
      .select('amount_cents, voided_at')
      .eq('owner_id', context.userId)
      .gte('payment_date', period.from)
      .lte('payment_date', period.to)
      .limit(5000),
  ]);
  const pl = profitAndLoss(data, { from: period.from, to: period.to });
  const receivedCents = (payments.data ?? []).filter((row) => !row.voided_at).reduce((sum, row) => sum + (row.amount_cents ?? 0), 0);
  return {
    data: {
      period: period.label,
      from: period.from,
      to: period.to,
      received: money(receivedCents),
      invoiced: money(pl.revenue.invoicedCents),
      stillOwedOnThoseInvoices: money(pl.revenue.outstandingCents),
      jobCosts: money(pl.directCostCents),
      ...(pl.directCostCents > 0 ? { jobCostsByType: costsByType(pl.directCosts) } : {}),
      overhead: money(pl.overheadCents),
      ...(pl.overhead.length ? { overheadByCategory: Object.fromEntries(pl.overhead.slice(0, 5).map((item) => [item.category, money(item.amountCents)])) } : {}),
      profit: money(pl.netProfitCents),
      margin: percent(pl.netMarginPercent),
      jobsThatBroughtInTheMost: pl.jobs.slice(0, 5).map((job) => ({
        job: job.name,
        invoiced: money(job.invoicedCents),
        profit: money(job.netProfitCents),
        margin: percent(job.netMarginPercent),
      })),
      howToRead:
        'received = money that came in during the period. profit = invoiced in the period minus job costs and overhead (as on the Reports screen). For "how much did I make", give the profit and what came in.',
    },
    isError: false,
  };
}

/* ---------- get_job_profit ---------- */

export function getJobProfitOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'get_job_profit',
      description:
        'One job\x27s money, a project or a maintenance plan: the price agreed, invoiced, paid, still owed, costs by type (materials, labor, subcontractors...), labor hours, overhead, profit and margin, and the biggest costs. Use for "did I make money on the Lee patio?", "how much have I spent on the Smith job?", "what\x27s my margin on the Jones remodel?".',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          job: { type: 'string', description: 'Words of the job or project name ("patio", "Lee patio").' },
          customer: { type: 'string', description: 'The customer, if they said one.' },
        },
      },
    },
  };
}

export interface JobRow {
  key: JobKey;
  name: string;
  customer: string | null;
  status: string;
}

const JOB_STOP_WORDS = new Set(['the', 'job', 'project', 'on', 'my', 'for', 'of', 'de', 'el', 'la', 'del', 'proyecto', 'trabajo', 'obra', 'projeto', 'o', 'a', 'do', 'da']);

/** Jobs whose name and customer together have every word said (sounding the same or starting it). */
export function matchJobs(jobs: JobRow[], words: string): JobRow[] {
  const said = plainText(words)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 2 && !JOB_STOP_WORDS.has(word));
  if (said.length === 0) return jobs;
  return jobs.filter((job) => {
    const pool = plainText(`${job.name} ${job.customer ?? ''}`).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return said.every((word) => pool.some((real) => real.startsWith(word) || sameSound(word, real)));
  });
}

const STATUS_WORD: Record<string, string> = {
  planned: 'planned',
  in_progress: 'in progress',
  on_hold: 'on hold',
  completed: 'completed',
  cancelled: 'cancelled',
  active: 'active plan',
  stopped: 'stopped plan',
};

async function findJob(db: Db, ownerId: string, args: Record<string, unknown>): Promise<JobRow | { error: string }> {
  const job = said(args.job, 80);
  const customer = said(args.customer, 80);
  if (!job && !customer) return { error: 'Ask which job (its name or the customer).' };
  const [projects, plans, people] = await Promise.all([
    db.from('pro_crm_projects').select('id, name, status, customer_id').eq('owner_id', ownerId).order('updated_at', { ascending: false }).limit(300),
    db.from('pro_crm_maintenance_plans').select('id, name, is_active, customer_id').eq('owner_id', ownerId).limit(300),
    customer ? customersNamed(db, ownerId, customer) : Promise.resolve(null),
  ]);
  if (people && people.length === 0) return { error: `No customer matches "${customer}". Ask them to say the name again.` };
  const allowed = people ? new Set(people.map((row) => row.id)) : null;
  const projectRows = (projects.data ?? []).filter((row) => !allowed || (row.customer_id && allowed.has(row.customer_id)));
  const planRows = (plans.data ?? []).filter((row) => !allowed || (row.customer_id && allowed.has(row.customer_id)));
  const names = await customerNames(db, ownerId, [...projectRows, ...planRows].map((row) => row.customer_id ?? ''));
  const jobs: JobRow[] = [
    ...projectRows.map((row) => ({ key: `project:${row.id}` as JobKey, name: row.name, customer: row.customer_id ? names.get(row.customer_id) ?? null : null, status: row.status })),
    ...planRows.map((row) => ({ key: `plan:${row.id}` as JobKey, name: row.name, customer: row.customer_id ? names.get(row.customer_id) ?? null : null, status: row.is_active ? 'active' : 'stopped' })),
  ];
  const found = matchJobs(jobs, job);
  const label = (row: JobRow) => `${row.name}${row.customer ? ` (${row.customer}, ${STATUS_WORD[row.status] ?? row.status})` : ` (${STATUS_WORD[row.status] ?? row.status})`}`;
  if (found.length === 0) return { error: `No project or maintenance plan matches${job ? ` "${job}"` : ''}${customer ? ` for ${customer}` : ''}. Ask which job they mean.` };
  if (found.length > 1) return { error: `Several jobs match: ${found.slice(0, 5).map(label).join('; ')}. Ask which one.` };
  return found[0];
}

export async function runGetJobProfit(args: Record<string, unknown>, context: { userId: string; timeZone: string }): Promise<ProToolResult> {
  const db = createServiceRoleClient();
  const job = await findJob(db, context.userId, args);
  if ('error' in job) return { data: { error: job.error }, isError: true };
  const data = await loadOwnerJobData(db, context.userId, { only: job.key, today: todayIn(context.timeZone) });
  const fin = jobFinancialsFrom(data, job.key);
  const info = data.jobs.get(job.key);
  const basisNote =
    fin.revenueBasis === 'contract'
      ? 'Nothing is invoiced yet: profit is against the price agreed.'
      : fin.revenueBasis === 'none'
        ? 'No price agreed and nothing invoiced yet: only the costs are known.'
        : 'Profit is what was invoiced minus every cost and the overhead.';
  return {
    data: {
      job: job.name,
      kind: job.key.startsWith('plan:') ? 'maintenance plan' : 'project',
      customer: job.customer,
      status: STATUS_WORD[job.status] ?? job.status,
      ...(info?.startDate ? { started: info.startDate } : {}),
      ...(info?.endDate ? { finish: info.endDate } : {}),
      priceAgreed: fin.revenue.contractCents === null ? null : money(fin.revenue.contractCents),
      invoiced: money(fin.revenue.invoicedCents),
      paid: money(fin.revenue.collectedCents),
      stillOwed: money(fin.revenue.outstandingCents),
      costsByType: costsByType(fin.costs),
      laborHours: Math.round(fin.laborHours * 10) / 10,
      overhead: `${money(fin.overheadCents)} (${fin.overheadPercent}% of costs)`,
      totalCost: money(fin.totalCostCents),
      profit: money(fin.netProfitCents),
      margin: percent(fin.netMarginPercent),
      howToRead: basisNote,
      biggestCosts: [...fin.lines]
        .sort((a, b) => b.amountCents - a.amountCents)
        .slice(0, 5)
        .map((line) => ({
          ...(line.date ? { date: line.date } : {}),
          type: COST_BUCKET_LABELS[line.bucket] ?? line.bucket,
          what: redactForModel(line.description).slice(0, 120),
          amount: money(line.amountCents),
        })),
    },
    isError: false,
  };
}

/* ---------- get_expenses ---------- */

export function getExpensesOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'get_expenses',
      description:
        'Money the pro spent in a period: the total, by category, and the expenses (date, what, category, amount, job). Narrow it with words (a store, "gravel", a supplier) or a category. Use for "what did I spend at Home Depot this month?", "how much on gas this year?", "my expenses last month".',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ...periodParams,
          search: { type: 'string', description: 'Words to look for: a store, a supplier, what was bought.' },
          category: { type: 'string', description: 'A category if they said one: Fuel (gas), Materials, Labor, Tools, Meals...' },
        },
      },
    },
  };
}

export interface ExpenseRow {
  id: string;
  amount_cents: number;
  category: string;
  expense_date: string;
  description: string | null;
  note: string | null;
  project: string | null;
  supplier: string | null;
}

const EXPENSE_STOP_WORDS = new Set(['the', 'at', 'on', 'for', 'from', 'my', 'en', 'de', 'el', 'la', 'em', 'no', 'na', 'do', 'da']);

/** Expenses with every word said in what was bought, the note, the category, the supplier or the job. */
export function filterExpenses(rows: ExpenseRow[], search: string, category: string): ExpenseRow[] {
  const words = plainText(search)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 2 && !EXPENSE_STOP_WORDS.has(word));
  const wanted = plainText(category);
  const gas = /^(gas|gasoline|fuel|gasolina|combustivel)$/.test(wanted);
  return rows.filter((row) => {
    const rowCategory = plainText(row.category);
    if (wanted && !(rowCategory === wanted || rowCategory.startsWith(wanted) || (gas && rowCategory === 'fuel'))) return false;
    if (words.length === 0) return true;
    const pool = plainText([row.description, row.note, row.category, row.supplier, row.project].filter(Boolean).join(' ')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return words.every((word) => pool.some((real) => real.startsWith(word) || sameSound(word, real)));
  });
}

export function expenseSummary(rows: ExpenseRow[]) {
  const byCategory = new Map<string, number>();
  for (const row of rows) byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + row.amount_cents);
  const newest = [...rows].sort((a, b) => b.expense_date.localeCompare(a.expense_date));
  return {
    count: rows.length,
    total: money(rows.reduce((sum, row) => sum + row.amount_cents, 0)),
    byCategory: Object.fromEntries([...byCategory.entries()].sort((a, b) => b[1] - a[1]).map(([name, cents]) => [name, money(cents)])),
    expenses: newest.slice(0, 20).map((row) => ({
      date: row.expense_date,
      what: redactForModel([row.description, row.supplier && !(row.description ?? '').includes(row.supplier) ? row.supplier : ''].filter(Boolean).join(' · ') || row.note || row.category).slice(0, 120),
      category: row.category,
      amount: money(row.amount_cents),
      ...(row.project ? { job: row.project } : {}),
    })),
    ...(rows.length > 20 ? { notListed: rows.length - 20 } : {}),
  };
}

export async function runGetExpenses(args: Record<string, unknown>, context: { userId: string; timeZone: string }): Promise<ProToolResult> {
  const period = resolvePeriod(args, todayIn(context.timeZone));
  if ('error' in period) return { data: { error: period.error }, isError: true };
  const db = createServiceRoleClient();
  const { data, error } = await db
    .from('pro_crm_expenses')
    .select('id, amount_cents, category, expense_date, description, note, project_id, supplier_id')
    .eq('owner_id', context.userId)
    .gte('expense_date', period.from)
    .lte('expense_date', period.to)
    .limit(3000);
  if (error) return { data: { error: 'Could not read the expenses right now.' }, isError: true };
  const raw = data ?? [];
  const projectIds = [...new Set(raw.map((row) => row.project_id).filter((id): id is string => Boolean(id)))];
  const [projects, suppliers] = await Promise.all([
    projectIds.length ? db.from('pro_crm_projects').select('id, name').eq('owner_id', context.userId).in('id', projectIds) : Promise.resolve({ data: [] as Array<{ id: string; name: string }> }),
    customerNames(db, context.userId, raw.map((row) => row.supplier_id ?? '')),
  ]);
  const projectName = new Map((projects.data ?? []).map((row) => [row.id, row.name]));
  const rows: ExpenseRow[] = raw.map((row) => ({
    id: row.id,
    amount_cents: row.amount_cents,
    category: row.category,
    expense_date: row.expense_date,
    description: row.description,
    note: row.note,
    project: row.project_id ? projectName.get(row.project_id) ?? null : null,
    supplier: row.supplier_id ? suppliers.get(row.supplier_id) ?? null : null,
  }));
  const search = said(args.search, 80);
  const category = said(args.category, 40);
  const found = filterExpenses(rows, search, category);
  return {
    data: {
      period: period.label,
      ...(search ? { lookingFor: search } : {}),
      ...(category ? { category } : {}),
      ...expenseSummary(found),
      ...((search || category) && found.length === 0 ? { note: `No expenses match in ${period.label}. Mileage is not here (get_trip_costs).` } : {}),
    },
    isError: false,
  };
}
