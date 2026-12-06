import { createServiceRoleClient } from '@/lib/supabase/server';
import { contactDisplayName } from '@/lib/crm/contact-name';
import { loadTaxYearSummary } from '@/lib/tax/year-summary';
import type { OpenAiTool } from '@/lib/agent/tools';
import type { ChatCustomerCard } from '@/lib/types/chat';
// pro-customers uses customersNamed, todayIn and usd from here; both sides only call each other at run time.
import { getCustomerOpenAiTool, runGetCustomer } from '@/lib/agent/pro-customers';
import { getCalendarOpenAiTool, runGetCalendar } from '@/lib/agent/pro-appointments';
import { getJobRequestsOpenAiTool, runGetJobRequests } from '@/lib/agent/pro-leads';
import { getDocumentOpenAiTool, runGetDocument } from '@/lib/agent/pro-documents';
import { getSavedPricesOpenAiTool, runGetSavedPrices } from '@/lib/agent/pro-prices';
import { getExpensesOpenAiTool, getJobProfitOpenAiTool, getMoneyOpenAiTool, runGetExpenses, runGetJobProfit, runGetMoney } from '@/lib/agent/pro-money';
import { runMaintenanceDays } from '@/lib/agent/pro-maintenance';
import { getPurchaseOrdersOpenAiTool, runGetPurchaseOrders } from '@/lib/agent/pro-orders';
import { redactForModel } from '@/lib/chat/probot-redact';
import { bookingPersonName, bookingProfileNames } from '@/lib/booking/timeOffClash';
import type { CrmDb } from '@/lib/crm/crm-scope';
import { activeTrades, searchCatalog, tradesOwnerFor } from '@/lib/protrades/server';

/**
 * Read-only CRM tools for a signed-in pro (the CRM owner) chatting with ProBot.
 * "Who owes me money?", "When does that project finish?", "Any maintenance on the 26th?"
 * Every query is filtered by the pro's own owner_id. Nothing here writes.
 * Dates are worked out here, in the pro's time zone, never by the model.
 */
export const PRO_TOOL_NAMES = [
  'get_customer',
  'get_customers',
  'get_open_invoices',
  'get_estimates_waiting',
  'get_projects',
  'get_maintenance_on',
  'get_day_schedule',
  'get_calendar',
  'get_job_requests',
  'get_document',
  'get_saved_prices',
  'get_money',
  'get_job_profit',
  'get_expenses',
  'get_purchase_orders',
  'get_trip_costs',
  'get_tax_summary',
  'get_plant_in_database',
] as const;

export type ProToolName = (typeof PRO_TOOL_NAMES)[number];

export function isProTool(name: string): name is ProToolName {
  return (PRO_TOOL_NAMES as readonly string[]).includes(name);
}

export const DEFAULT_PRO_TIME_ZONE = 'America/Los_Angeles';

const customerParam = {
  type: 'string',
  description: 'Optional. Part of a customer name they just said. Leave out to include every customer.',
};
const dayParam = {
  type: 'string',
  description:
    'The day exactly as the pro said it: "today", "tomorrow", "26", "the 26th", "monday", "Nov 26", or "2026-11-26". The server works out the date.',
};

export function proOpenAiTools(): OpenAiTool[] {
  return [
    getCustomerOpenAiTool(),
    {
      type: 'function',
      function: {
        name: 'get_customers',
        description:
          'Every contact with the Customer role: the count and their names. Use for "how many customers", "who are my customers", "list my customers". Say the count from this tool. Projects, invoices, and sample replies are not a customer list.',
        parameters: { type: 'object', additionalProperties: false, properties: {} },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_open_invoices',
        description:
          'Invoices not fully paid yet (sent, partial, overdue): customer, balance still owed, due date, days late, and the total owed. Use for "who owes me money", "any invoice open", "what is overdue".',
        parameters: { type: 'object', additionalProperties: false, properties: { customer: customerParam } },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_estimates_waiting',
        description: 'Estimates sent to customers and not accepted or declined yet, with amount and days waiting.',
        parameters: { type: 'object', additionalProperties: false, properties: { customer: customerParam } },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_projects',
        description:
          'Projects with status, start date, end date (when it should finish) and days left. Pick "when" from the question: "coming up", "next", "starting", "upcoming" -> upcoming (not started yet). "in progress", "running", "working on" -> in_progress. "finishing", "ending", "due" -> finishing (ends in the next 14 days). Otherwise all. Answer only with the projects returned, and use the count given.',
        parameters: {
          type: 'object',
          additionalProperties: false,
          properties: {
            customer: customerParam,
            when: { type: 'string', enum: ['upcoming', 'in_progress', 'finishing', 'all'], description: 'Which projects to list. Default all open ones.' },
            includeFinished: { type: 'boolean', description: 'Also list completed and cancelled projects.' },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_maintenance_on',
        description:
          'Maintenance visits due (from each house\'s schedule) and visits logged: on one day, or day by day for a week ("this week" is Monday to Sunday, with what is done and not done) or several days. For one day with nothing due, also gives the next maintenance after it.',
        parameters: {
          type: 'object',
          additionalProperties: false,
          properties: {
            day: dayParam,
            days: { type: 'integer', description: 'How many days from that day, up to 14 ("the next 3 days").' },
            week: { type: 'string', enum: ['this', 'next'], description: 'For "this week" or "next week" (no day needed).' },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_day_schedule',
        description:
          'Everything on one day: appointments and meetings, estimate visits homeowners booked, maintenance due, projects running, and invoices due. Use for "what do I have tomorrow".',
        parameters: { type: 'object', additionalProperties: false, required: ['day'], properties: { day: dayParam } },
      },
    },
    getCalendarOpenAiTool(),
    getJobRequestsOpenAiTool(),
    getDocumentOpenAiTool(),
    getSavedPricesOpenAiTool(),
    getMoneyOpenAiTool(),
    getJobProfitOpenAiTool(),
    getExpensesOpenAiTool(),
    getPurchaseOrdersOpenAiTool(),
    {
      type: 'function',
      function: {
        name: 'get_trip_costs',
        description:
          'Driving costs from the mileage log for a period, grouped by trip type (Estimate, Repair visit...) or by customer: trips, miles, cost, and average cost per trip. Use for "how much do I spend driving", "what do estimates cost me in gas", "which customer costs me the most to drive to".',
        parameters: {
          type: 'object',
          additionalProperties: false,
          properties: {
            from: { type: 'string', description: 'First day, YYYY-MM-DD. Default: January 1 of this year.' },
            to: { type: 'string', description: 'Last day, YYYY-MM-DD. Default: today.' },
            group_by: { type: 'string', enum: ['type', 'customer'], description: 'Default: type.' },
          },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_tax_summary',
        description:
          'The pro\'s books for one tax year, Schedule C style: income received, expenses by Schedule C line (meals at 50%), mileage standard vs actual (the larger is used), net profit, self-employment tax estimate and the quarterly estimate, 1099s to send, missing W-9s, missing receipts. Use for taxes: "prepare my taxes", "do I owe taxes", "my deductions", "Schedule C", "1099s". For income or profit of a month, quarter or year, use get_money; for a list of expenses, get_expenses.',
        parameters: {
          type: 'object',
          additionalProperties: false,
          properties: { year: { type: 'integer', description: 'Tax year, e.g. 2026. Default: this year.' } },
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_plant_in_database',
        description:
          'Look a plant up in the Hub landscape database (ProTrades), like PlantCam\x27s "Find in database": matching items with their typical price and a link that opens the database searched. Use after a plant photo was identified, or when the pro asks if a plant is in the database or what it costs.',
        parameters: {
          type: 'object',
          additionalProperties: false,
          required: ['name'],
          properties: {
            name: { type: 'string', description: 'Common name, e.g. "Texas Ranger".' },
            scientific_name: { type: 'string', description: 'Latin name if known, e.g. "Leucophyllum frutescens".' },
          },
        },
      },
    },
  ];
}

export interface ProToolResult {
  data: unknown;
  isError: boolean;
  /** Records to open from the answer (never sent to the model). Hub paths without locale. */
  links?: { label: string; href: string }[];
  /** A customer's contact details for the pro (get_customer). Never sent to the model. */
  customerCard?: ChatCustomerCard;
}

type PageLang = 'en' | 'es' | 'pt';

/** One list page per question, not a chip for each record. */
/** noun: a list that joins others in one line ("your invoices and estimates"); pt keeps its own possessive. */
const TOOL_PAGE: Partial<Record<ProToolName, { href: string; label: Record<PageLang, string>; line: Record<PageLang, string>; noun?: Record<PageLang, string> }>> = {
  get_customers: {
    href: '/crm/customers',
    label: { en: 'Contacts', es: 'Contactos', pt: 'Contatos' },
    line: {
      en: 'You can see all your contacts here.',
      es: 'Puedes ver todos tus contactos aquí.',
      pt: 'Você pode ver todos os seus contatos aqui.',
    },
    noun: { en: 'contacts', es: 'contactos', pt: 'seus contatos' },
  },
  get_trip_costs: {
    href: '/crm/mileage',
    label: { en: 'Mileage', es: 'Millaje', pt: 'Quilometragem' },
    line: {
      en: 'All your trips and their routes are here.',
      es: 'Todos tus viajes y sus rutas están aquí.',
      pt: 'Todas as suas viagens e rotas estão aqui.',
    },
  },
  get_tax_summary: {
    href: '/crm/reports?tab=tax',
    label: { en: 'Tax summary', es: 'Resumen de impuestos', pt: 'Resumo de impostos' },
    line: {
      en: 'Your full tax summary, with a file for your accountant, is here.',
      es: 'Tu resumen de impuestos completo, con un archivo para tu contador, está aquí.',
      pt: 'Seu resumo de impostos completo, com um arquivo para o seu contador, está aqui.',
    },
  },
  get_open_invoices: {
    href: '/crm/invoices',
    label: { en: 'Invoices', es: 'Facturas', pt: 'Faturas' },
    line: {
      en: 'You can see all your invoices here.',
      es: 'Puedes ver todas tus facturas aquí.',
      pt: 'Você pode ver todas as suas faturas aqui.',
    },
    noun: { en: 'invoices', es: 'facturas', pt: 'suas faturas' },
  },
  get_estimates_waiting: {
    href: '/crm/estimates',
    label: { en: 'Estimates', es: 'Estimados', pt: 'Orçamentos' },
    line: {
      en: 'You can see all your estimates here.',
      es: 'Puedes ver todos tus estimados aquí.',
      pt: 'Você pode ver todos os seus orçamentos aqui.',
    },
    noun: { en: 'estimates', es: 'estimados', pt: 'seus orçamentos' },
  },
  get_projects: {
    href: '/crm/projects',
    label: { en: 'Projects', es: 'Proyectos', pt: 'Projetos' },
    line: {
      en: 'You can see all your projects here.',
      es: 'Puedes ver todos tus proyectos aquí.',
      pt: 'Você pode ver todos os seus projetos aqui.',
    },
    noun: { en: 'projects', es: 'proyectos', pt: 'seus projetos' },
  },
  get_day_schedule: {
    href: '/crm/calendar',
    label: { en: 'Calendar', es: 'Calendario', pt: 'Calendário' },
    line: {
      en: 'You can see your schedule here.',
      es: 'Puedes ver tu agenda aquí.',
      pt: 'Você pode ver sua agenda aqui.',
    },
  },
  get_calendar: {
    href: '/crm/calendar',
    label: { en: 'Calendar', es: 'Calendario', pt: 'Calendário' },
    line: {
      en: 'You can see your schedule here.',
      es: 'Puedes ver tu agenda aquí.',
      pt: 'Você pode ver sua agenda aqui.',
    },
  },
  get_job_requests: {
    href: '/crm/customers',
    label: { en: 'Contacts', es: 'Contactos', pt: 'Contatos' },
    line: {
      en: 'Job requests waiting for you are also in Contacts.',
      es: 'Las solicitudes de trabajo pendientes también están en Contactos.',
      pt: 'Os pedidos de trabalho pendentes também estão em Contatos.',
    },
  },
  get_money: {
    href: '/crm/reports?tab=pl',
    label: { en: 'Profit and loss', es: 'Pérdidas y ganancias', pt: 'Lucros e perdas' },
    line: {
      en: 'Your full profit and loss is here.',
      es: 'Tu estado de pérdidas y ganancias completo está aquí.',
      pt: 'Seu relatório de lucros e perdas completo está aqui.',
    },
  },
  get_job_profit: {
    href: '/crm/projects',
    label: { en: 'Projects', es: 'Proyectos', pt: 'Projetos' },
    line: {
      en: 'Each project shows its money on its page.',
      es: 'Cada proyecto muestra su dinero en su página.',
      pt: 'Cada projeto mostra o dinheiro na página dele.',
    },
  },
  get_expenses: {
    href: '/crm/expenses',
    label: { en: 'Expenses', es: 'Gastos', pt: 'Despesas' },
    line: {
      en: 'All your expenses are here.',
      es: 'Todos tus gastos están aquí.',
      pt: 'Todas as suas despesas estão aqui.',
    },
  },
  get_purchase_orders: {
    href: '/crm/purchase-orders',
    label: { en: 'Purchase orders', es: 'Órdenes de compra', pt: 'Pedidos de compra' },
    line: {
      en: 'Your purchase orders are here.',
      es: 'Tus órdenes de compra están aquí.',
      pt: 'Seus pedidos de compra estão aqui.',
    },
  },
  get_saved_prices: {
    href: '/crm/services',
    label: { en: 'Services', es: 'Servicios', pt: 'Serviços' },
    line: {
      en: 'Your services and prices are here.',
      es: 'Tus servicios y precios están aquí.',
      pt: 'Seus serviços e preços estão aqui.',
    },
  },
  get_maintenance_on: {
    href: '/crm/maintenance',
    label: { en: 'Maintenance', es: 'Mantenimiento', pt: 'Manutenção' },
    line: {
      en: 'You can see your maintenance here.',
      es: 'Puedes ver tu mantenimiento aquí.',
      pt: 'Você pode ver sua manutenção aqui.',
    },
    noun: { en: 'maintenance', es: 'mantenimiento', pt: 'sua manutenção' },
  },
};

/** The page button and the line under the answer for the tools that just ran. */
export function pagesForTools(names: string[], locale: string | undefined): { links: { label: string; href: string }[]; lines: string[] } {
  const lang: PageLang = locale === 'es' || locale === 'pt' ? locale : 'en';
  const links: { label: string; href: string }[] = [];
  const lines: string[] = [];
  const seen = new Set<string>();
  /** The lists (invoices, estimates…) share one line, placed where the first of them was. */
  const nouns: string[] = [];
  let listLineAt = -1;
  let singleListLine = '';
  for (const name of names) {
    if (!isProTool(name)) continue;
    const page = TOOL_PAGE[name];
    if (!page || seen.has(page.href)) continue;
    seen.add(page.href);
    links.push({ label: page.label[lang], href: page.href });
    if (page.noun) {
      if (listLineAt < 0) {
        listLineAt = lines.length;
        lines.push('');
        singleListLine = page.line[lang];
      }
      nouns.push(page.noun[lang]);
    } else {
      lines.push(page.line[lang]);
    }
  }
  if (listLineAt >= 0) lines[listLineAt] = nouns.length === 1 ? singleListLine : listsLine(nouns, lang);
  return { links, lines };
}

/** "You can see all your invoices, estimates and projects here." in their language. */
function listsLine(nouns: string[], lang: PageLang): string {
  const and = { en: 'and', es: 'y', pt: 'e' }[lang];
  const joined = `${nouns.slice(0, -1).join(', ')} ${and} ${nouns[nouns.length - 1]}`;
  if (lang === 'es') return `Puedes ver tus ${joined} aquí.`;
  if (lang === 'pt') return `Você pode ver ${joined} aqui.`;
  return `You can see all your ${joined} here.`;
}

/* ---------- dates ---------- */

/** YYYY-MM-DD for "now" in a time zone. */
export function todayIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function parseIso(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`);
}

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(isoDate: string, days: number): string {
  const date = parseIso(isoDate);
  date.setUTCDate(date.getUTCDate() + days);
  return iso(date);
}

function daysBetween(from: string, to: string): number {
  return Math.round((parseIso(to).getTime() - parseIso(from).getTime()) / 86_400_000);
}

function weekdayName(isoDate: string): string {
  return parseIso(isoDate).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WEEKDAYS_ES_PT: Record<string, number> = {
  domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6,
  segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5,
};

function validDay(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return iso(date);
}

/**
 * Turn what the pro said into a date. A bare day of the month ("the 26th") is this month
 * if it has not passed yet, otherwise next month.
 */
export function resolveDay(raw: string, today: string): string | null {
  const text = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
  if (!text) return null;
  if (/^(today|hoy|hoje)$/.test(text)) return today;
  if (/^(tomorrow|manana|amanha)$/.test(text)) return addDays(today, 1);
  if (/^(yesterday|ayer|ontem)$/.test(text)) return addDays(today, -1);

  const isoMatch = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) return validDay(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));

  const [year, month] = today.split('-').map(Number);
  const slash = text.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (slash) {
    const y = slash[3] ? (slash[3].length === 2 ? 2000 + Number(slash[3]) : Number(slash[3])) : year;
    const found = validDay(y, Number(slash[1]), Number(slash[2]));
    if (found && !slash[3] && found < today) return validDay(y + 1, Number(slash[1]), Number(slash[2]));
    return found;
  }

  const monthIndex = MONTHS.findIndex((name) => text.includes(name));
  const dayNumber = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/);
  if (monthIndex >= 0 && dayNumber) {
    const found = validDay(year, monthIndex + 1, Number(dayNumber[1]));
    if (found && found < addDays(today, -31)) return validDay(year + 1, monthIndex + 1, Number(dayNumber[1]));
    return found;
  }
  if (dayNumber && /^(the\s+|el\s+|dia\s+|o\s+dia\s+)?\d{1,2}(st|nd|rd|th)?$/.test(text)) {
    const day = Number(dayNumber[1]);
    const thisMonth = validDay(year, month, day);
    if (thisMonth && thisMonth >= today) return thisMonth;
    return month === 12 ? validDay(year + 1, 1, day) : validDay(year, month + 1, day);
  }

  const weekdayWord = text.replace(/^(next|this|el|la|o|a|proximo|proxima)\s+/, '').replace(/-feira$/, '');
  let weekday = WEEKDAYS.indexOf(weekdayWord);
  if (weekday < 0 && weekdayWord in WEEKDAYS_ES_PT) weekday = WEEKDAYS_ES_PT[weekdayWord];
  if (weekday >= 0) {
    const current = parseIso(today).getUTCDay();
    const ahead = (weekday - current + 7) % 7 || 7;
    return addDays(today, ahead);
  }
  return null;
}

/* ---------- helpers ---------- */

/** Same "1234.00 USD" format the price guard already trusts on place records. */
export function usd(cents: number | null | undefined): string | null {
  if (typeof cents !== 'number') return null;
  return `${(cents / 100).toFixed(2)} USD`;
}

interface CustomerRow {
  id: string;
  first_name: string;
  last_name: string;
  display_name: string | null;
  company_name: string | null;
}

type Db = ReturnType<typeof createServiceRoleClient>;

export async function customersNamed(db: Db, ownerId: string, name: string): Promise<CustomerRow[]> {
  const words = name.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').split(/\s+/).filter((word) => word.length >= 2).slice(0, 3);
  if (words.length === 0) return [];
  let query = db
    .from('pro_crm_customers')
    .select('id, first_name, last_name, display_name, company_name')
    .eq('owner_id', ownerId);
  for (const word of words) {
    const like = `%${word}%`;
    query = query.or(`first_name.ilike.${like},last_name.ilike.${like},display_name.ilike.${like},company_name.ilike.${like}`);
  }
  const { data } = await query.limit(10);
  const rows = (data ?? []) as CustomerRow[];
  if (rows.length > 0) return rows;
  // Nothing spelled that way: voice notes get names a letter off ("Rick Pena" for Rick Penna),
  // so look for names that sound the same.
  const { data: all } = await db
    .from('pro_crm_customers')
    .select('id, first_name, last_name, display_name, company_name')
    .eq('owner_id', ownerId)
    .limit(1000);
  return closeNameMatches(words, (all ?? []) as CustomerRow[]);
}

/** A rough sound of a word: lower case, no accents, double letters made single, h after a consonant dropped. */
export function nameSound(word: string): string {
  return word
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/([bcdfgjklmnpqrstvwxz])h/g, '$1')
    .replace(/(.)\1+/g, '$1');
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
}

/** Two words that are the same name heard a little wrong (Pena/Penna, Jon/John, Smyth/Smith). */
export function sameSound(said: string, real: string): boolean {
  const a = nameSound(said);
  const b = nameSound(real);
  if (!a || !b) return false;
  if (a === b) return true;
  const longest = Math.max(a.length, b.length);
  if (longest < 4) return false;
  return editDistance(a, b) <= (longest >= 7 ? 2 : 1);
}

/**
 * Customers whose name has a close word for every word said (each said word sounds like some word
 * of the name). Best first: the most words that sound exactly the same. Up to 5.
 */
export function closeNameMatches<T extends CustomerRow>(words: string[], rows: T[]): T[] {
  const scored: { row: T; exact: number }[] = [];
  for (const row of rows) {
    const nameWords = [row.first_name, row.last_name, row.display_name, row.company_name]
      .filter(Boolean)
      .join(' ')
      .split(/\s+/)
      .filter((word) => word.length >= 2);
    let exact = 0;
    const all = words.every((said) => {
      const hit = nameWords.find((real) => sameSound(said, real));
      if (hit && nameSound(hit) === nameSound(said)) exact += 1;
      return Boolean(hit);
    });
    if (all) scored.push({ row, exact });
  }
  scored.sort((a, b) => b.exact - a.exact);
  // When one name sounds exactly right on every word, the looser ones are noise.
  const best = scored[0]?.exact ?? 0;
  const top = best === words.length ? scored.filter((item) => item.exact === best) : scored;
  return top.slice(0, 5).map((item) => item.row);
}

/** Customer names for speech-to-text, so a voice note hears "Rick Penna" and not "Rick and Payroll". */
export async function customerNameHints(db: Db, ownerId: string): Promise<string[]> {
  const { data } = await db
    .from('pro_crm_customers')
    .select('first_name, last_name, display_name, company_name')
    .eq('owner_id', ownerId)
    .order('updated_at', { ascending: false })
    .limit(60);
  const names = new Set<string>();
  for (const row of (data ?? []) as Omit<CustomerRow, 'id'>[]) {
    const name = (row.display_name || [row.first_name, row.last_name].filter(Boolean).join(' ') || row.company_name || '').trim();
    if (name) names.add(name.slice(0, 60));
  }
  return [...names];
}

export async function customerNames(db: Db, ownerId: string, ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const { data } = await db
    .from('pro_crm_customers')
    .select('id, first_name, last_name, display_name, company_name')
    .eq('owner_id', ownerId)
    .in('id', unique);
  return new Map(((data ?? []) as CustomerRow[]).map((row) => [row.id, contactDisplayName(row)]));
}

/** Filter ids for an optional customer name. null = no filter; [] = nobody matched. */
async function customerFilter(db: Db, ownerId: string, customer: unknown): Promise<{ ids: string[] | null; matched: string[] }> {
  if (typeof customer !== 'string' || !customer.trim()) return { ids: null, matched: [] };
  const rows = await customersNamed(db, ownerId, customer);
  return { ids: rows.map((row) => row.id), matched: rows.map((row) => contactDisplayName(row)) };
}

const FREQUENCY_DAYS: Record<string, number> = { weekly: 7, biweekly: 14 };
const FREQUENCY_MONTHS: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12 };

function addMonths(isoDate: string, months: number): string {
  const date = parseIso(isoDate);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0, 12)).getUTCDate();
  date.setUTCDate(Math.min(day, last));
  return iso(date);
}

/** Planned visit dates from next_visit_date, stepping by the plan's frequency, through `until`. */
export function planVisitDates(next: string, frequency: string, until: string, endDate: string | null): string[] {
  const dates: string[] = [];
  let current = next;
  for (let guard = 0; guard < 400 && current <= until; guard += 1) {
    if (endDate && current > endDate) break;
    dates.push(current);
    if (FREQUENCY_DAYS[frequency]) current = addDays(current, FREQUENCY_DAYS[frequency]);
    else if (FREQUENCY_MONTHS[frequency]) current = addMonths(next, FREQUENCY_MONTHS[frequency] * (dates.length));
    else break;
  }
  return dates;
}

interface PlanRow {
  id: string;
  customer_id: string;
  name: string;
  frequency: string;
  next_visit_date: string | null;
  end_date: string | null;
  scope_of_work: string | null;
}

async function maintenanceDue(db: Db, ownerId: string, day: string) {
  const { data } = await db
    .from('pro_crm_maintenance_plans')
    .select('id, customer_id, name, frequency, next_visit_date, end_date, scope_of_work')
    .eq('owner_id', ownerId)
    .eq('is_active', true)
    .not('next_visit_date', 'is', null)
    .lte('next_visit_date', day);
  const plans = ((data ?? []) as PlanRow[]).filter((plan) => planVisitDates(plan.next_visit_date!, plan.frequency, day, plan.end_date).includes(day));
  return plans;
}

async function nextMaintenanceAfter(db: Db, ownerId: string, day: string) {
  const { data } = await db
    .from('pro_crm_maintenance_plans')
    .select('id, customer_id, name, frequency, next_visit_date, end_date, scope_of_work')
    .eq('owner_id', ownerId)
    .eq('is_active', true)
    .not('next_visit_date', 'is', null)
    .limit(300);
  const horizon = addDays(day, 120);
  let best: { date: string; plan: PlanRow } | null = null;
  for (const plan of (data ?? []) as PlanRow[]) {
    const date = planVisitDates(plan.next_visit_date!, plan.frequency, horizon, plan.end_date).find((value) => value > day);
    if (date && (!best || date < best.date)) best = { date, plan };
  }
  return best;
}

interface VisitRow {
  id: string;
  customer_id: string;
  maintenance_plan_id: string | null;
  status: string;
  started_at: string;
}

function dayRangeUtc(day: string): { from: string; to: string } {
  // Wide window, then keep only rows whose local date is the day.
  return { from: `${addDays(day, -1)}T00:00:00Z`, to: `${addDays(day, 2)}T00:00:00Z` };
}

function localDate(isoTime: string, timeZone: string): string {
  return todayIn(timeZone, new Date(isoTime));
}

function localTime(isoTime: string, timeZone: string): string {
  return new Date(isoTime).toLocaleTimeString('en-US', { timeZone, hour: 'numeric', minute: '2-digit' });
}

/* ---------- tools ---------- */

/**
 * PlantCam's "Find in database" for ProBot: the genus finds more of the database than a full species
 * name, then the common name. The link opens the landscape database already searched.
 */
async function findPlantInDatabase(args: Record<string, unknown>, ownerId: string, db: Db): Promise<ProToolResult> {
  const name = typeof args.name === 'string' ? args.name.trim().slice(0, 80) : '';
  const latin = typeof args.scientific_name === 'string' ? args.scientific_name.trim().slice(0, 80) : '';
  if (!name && !latin) return { data: { error: 'Ask which plant.' }, isError: true };
  const { ownerId: tradesOwner } = await tradesOwnerFor(ownerId, db);
  if (!(await activeTrades(tradesOwner, db)).includes('landscape')) {
    return {
      data: { error: 'The landscape database is part of ProTrades. Tell the pro to turn on Landscape in ProTrades to use it.', link: '/crm/protrades' },
      isError: true,
    };
  }
  const genus = latin.split(/s+/)[0] ?? '';
  const tries = [...new Set([latin, genus.length > 2 ? genus : '', name].filter(Boolean))];
  let query = '';
  let items: Awaited<ReturnType<typeof searchCatalog>>['items'] = [];
  for (const q of tries) {
    const result = await searchCatalog({ trade: 'landscape', q, page: 1, pageSize: 8 }, db);
    if (result.items.length > 0) {
      query = q;
      items = result.items;
      break;
    }
  }
  const searched = query || genus || name;
  return {
    data: {
      found: items.length,
      link: `/crm/protrades/landscape?q=${encodeURIComponent(searched)}`,
      items: items.map((item) => ({
        name: item.name,
        scientificName: item.scientific_name,
        category: item.category,
        unit: item.unit,
        typicalPrice: item.typical_price_cents != null ? usd(item.typical_price_cents) : null,
      })),
      note: items.length === 0 ? 'Not in the database yet. The pro can still add it as their own product.' : undefined,
    },
    isError: false,
  };
}

export interface ProToolContext {
  userId: string;
  timeZone: string;
}

export async function runProTool(name: ProToolName, args: Record<string, unknown>, context: ProToolContext): Promise<ProToolResult> {
  const db = createServiceRoleClient();
  const ownerId = context.userId;
  const today = todayIn(context.timeZone);

  try {
    if (name === 'get_plant_in_database') return await findPlantInDatabase(args, ownerId, db);
    if (name === 'get_customer') return await runGetCustomer(args, context);
    if (name === 'get_calendar') return await runGetCalendar(args, context);
    if (name === 'get_job_requests') return await runGetJobRequests(args, context);
    if (name === 'get_document') return await runGetDocument(args, context);
    if (name === 'get_saved_prices') return await runGetSavedPrices(args, context);
    if (name === 'get_money') return await runGetMoney(args, context);
    if (name === 'get_job_profit') return await runGetJobProfit(args, context);
    if (name === 'get_expenses') return await runGetExpenses(args, context);
    if (name === 'get_purchase_orders') return await runGetPurchaseOrders(args, context);
    // A week or several days (or no day said) is read day by day, done or not.
    if (name === 'get_maintenance_on' && (args.week === 'this' || args.week === 'next' || Number(args.days) > 1 || !(typeof args.day === 'string' && args.day.trim()))) {
      return await runMaintenanceDays(args, context);
    }

    if (name === 'get_trip_costs') {
      const isDay = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
      const from = isDay(args.from) ? String(args.from) : `${today.slice(0, 4)}-01-01`;
      const to = isDay(args.to) ? String(args.to) : today;
      const byCustomer = args.group_by === 'customer';
      const { data, error } = await db
        .from('pro_crm_mileage_trips')
        .select('*')
        .eq('owner_id', ownerId)
        .gte('trip_date', from)
        .lte('trip_date', to)
        .limit(5000);
      if (error) return { data: { error: error.message }, isError: true };
      const trips = (data ?? []) as Array<{ miles: number | string; amount_cents: number; purpose: string; customer_id: string | null; trip_type_id?: string | null }>;
      const typeIds = [...new Set(trips.map((t) => t.trip_type_id).filter((id): id is string => Boolean(id)))];
      const typeNames = new Map<string, string>();
      if (typeIds.length) {
        const { data: types } = await db.from('pro_crm_trip_types' as never).select('id, label').in('id', typeIds);
        for (const row of (types ?? []) as Array<{ id: string; label: string }>) typeNames.set(row.id, row.label);
      }
      const customerIds = [...new Set(trips.map((t) => t.customer_id).filter((id): id is string => Boolean(id)))];
      const customers = byCustomer ? await customerNames(db, ownerId, customerIds) : new Map<string, string>();
      const purposeName: Record<string, string> = { job: 'Job', estimate: 'Estimate', supply_run: 'Supply run', other: 'Other' };
      const groups = new Map<string, { trips: number; miles: number; cents: number }>();
      for (const trip of trips) {
        const key = byCustomer
          ? (trip.customer_id && customers.get(trip.customer_id)) || 'No customer'
          : (trip.trip_type_id && typeNames.get(trip.trip_type_id)) || purposeName[trip.purpose] || 'Other';
        const group = groups.get(key) ?? { trips: 0, miles: 0, cents: 0 };
        group.trips += 1;
        group.miles += Number(trip.miles) || 0;
        group.cents += trip.amount_cents || 0;
        groups.set(key, group);
      }
      const rows = [...groups.entries()]
        .sort((a, b) => b[1].cents - a[1].cents)
        .slice(0, 15)
        .map(([group, g]) => ({
          [byCustomer ? 'customer' : 'type']: group,
          trips: g.trips,
          miles: Math.round(g.miles * 10) / 10,
          cost: usd(g.cents),
          perTrip: usd(Math.round(g.cents / g.trips)),
        }));
      const totalCents = trips.reduce((sum, t) => sum + (t.amount_cents || 0), 0);
      return {
        data: {
          from,
          to,
          totalTrips: trips.length,
          totalMiles: Math.round(trips.reduce((sum, t) => sum + (Number(t.miles) || 0), 0) * 10) / 10,
          totalCost: usd(totalCents),
          groups: rows,
          note: 'Cost is miles × each vehicle\'s cost per mile. Answer in bullets, biggest cost first, with trips and the average per trip.',
        },
        isError: false,
      };
    }

    if (name === 'get_tax_summary') {
      const thisYear = Number(today.slice(0, 4));
      const asked = Number(args.year);
      const year = Number.isInteger(asked) && asked >= 2000 && asked <= thisYear ? asked : thisYear;
      const summary = await loadTaxYearSummary(db, ownerId, year);
      const money = (cents: number) => usd(cents) ?? '$0.00';
      return {
        data: {
          year,
          throughToday: year === thisYear ? today : null,
          incomeReceived: money(summary.grossReceiptsCents),
          expensesByLine: summary.lines.slice(0, 12).map((line) => ({
            line: line.line,
            label: line.label,
            deductible: money(line.deductibleCents),
            ...(line.spentCents !== line.deductibleCents ? { spent: money(line.spentCents) } : {}),
          })),
          vehicle: {
            businessMiles: summary.mileage.miles,
            standardMileage: money(summary.mileage.standardCents),
            irsRatePerMile: `${summary.mileage.rateCents}¢`,
            actualVehicleCosts: money(summary.mileage.actualCents),
            using: summary.mileage.best,
          },
          totalDeductions: money(summary.totalDeductionsCents),
          netProfit: money(summary.netProfitCents),
          selfEmploymentTaxEstimate: money(summary.selfEmploymentTaxCents),
          quarterlyPaymentEstimate: money(summary.quarterlySeTaxCents),
          form1099ToSend: summary.form1099.map((row) => ({ name: row.name, paid: money(row.paidCents), w9: row.hasW9 ? 'on file' : 'missing' })),
          missingReceipts: summary.missingReceipts.length,
          uncategorizedExpenses: summary.uncategorizedCount,
          note:
            'Figures come only from the Hub books. Explain in bullets: income, biggest deductions, the vehicle choice and why the larger one wins, net profit, the self-employment tax estimate (income tax comes on top), and what to fix (missing receipts, W-9s, uncategorized expenses). Say these are estimates to review with their tax professional. Never say you filed anything.',
        },
        isError: false,
      };
    }

    if (name === 'get_customers') {
      const { data, error } = await db
        .from('pro_crm_customers')
        .select('id, first_name, last_name, display_name, company_name')
        .eq('owner_id', ownerId)
        .order('display_name', { ascending: true })
        .limit(200);
      if (error) return { data: { error: error.message }, isError: true };
      const rows = (data ?? []) as CustomerRow[];
      let chosen = rows;
      if (rows.length > 0) {
        const { data: roleRows, error: roleError } = await db
          .from('pro_crm_contact_roles')
          .select('contact_id, pro_crm_roles!inner(slug)')
          .in('contact_id', rows.map((row) => row.id))
          .eq('pro_crm_roles.slug', 'customer');
        if (!roleError && roleRows) {
          const ids = new Set(roleRows.map((row) => row.contact_id));
          chosen = rows.filter((row) => ids.has(row.id));
        }
      }
      const names = chosen.map((row) => contactDisplayName(row));
      const listed = names.slice(0, 40);
      return {
        data: {
          count: chosen.length,
          customers: listed,
          ...(names.length > listed.length ? { more: names.length - listed.length } : {}),
          note: 'count is every contact with the Customer role. Say the count. Do not list the names. A Contacts button is added under your reply.',
        },
        isError: false,
      };
    }

    if (name === 'get_open_invoices') {
      const filter = await customerFilter(db, ownerId, args.customer);
      if (filter.ids && filter.ids.length === 0) return { data: { today, error: `No customer matches "${String(args.customer)}".` }, isError: false };
      let query = db
        .from('pro_crm_invoices')
        .select('id, display_id, invoice_number, customer_id, amount_cents, payment_applied_cents, status, due_date')
        .eq('owner_id', ownerId)
        .in('status', ['sent', 'partial', 'overdue'])
        .order('due_date', { ascending: true, nullsFirst: false })
        .limit(50);
      if (filter.ids) query = query.in('customer_id', filter.ids);
      const { data, error } = await query;
      if (error) return { data: { error: error.message }, isError: true };
      const rows = (data ?? []).map((row) => ({ ...row, balance: Math.max(0, row.amount_cents - (row.payment_applied_cents ?? 0)) }))
        .filter((row) => row.balance > 0);
      const names = await customerNames(db, ownerId, rows.map((row) => row.customer_id));
      const total = rows.reduce((sum, row) => sum + row.balance, 0);
      return {
        data: {
          today,
          count: rows.length,
          totalOwed: usd(total),
          invoices: rows.slice(0, 15).map((row) => ({
            number: row.invoice_number || row.display_id,
            customer: names.get(row.customer_id) ?? 'Unknown customer',
            balance: usd(row.balance),
            invoiceTotal: usd(row.amount_cents),
            dueDate: row.due_date,
            daysLate: row.due_date && row.due_date < today ? daysBetween(row.due_date, today) : 0,
            status: row.status,
          })),
          more: Math.max(0, rows.length - 15),
        },
        isError: false,
      };
    }

    if (name === 'get_estimates_waiting') {
      const filter = await customerFilter(db, ownerId, args.customer);
      if (filter.ids && filter.ids.length === 0) return { data: { today, error: `No customer matches "${String(args.customer)}".` }, isError: false };
      let query = db
        .from('pro_crm_estimates')
        .select('id, display_id, customer_id, amount_cents, job_area, due_date, updated_at')
        .eq('owner_id', ownerId)
        .eq('status', 'sent')
        .order('updated_at', { ascending: true })
        .limit(30);
      if (filter.ids) query = query.in('customer_id', filter.ids);
      const { data, error } = await query;
      if (error) return { data: { error: error.message }, isError: true };
      const names = await customerNames(db, ownerId, (data ?? []).map((row) => row.customer_id));
      return {
        data: {
          today,
          count: (data ?? []).length,
          estimates: (data ?? []).slice(0, 15).map((row) => ({
            number: row.display_id,
            customer: names.get(row.customer_id) ?? 'Unknown customer',
            amount: usd(row.amount_cents),
            area: row.job_area,
            validUntil: row.due_date,
            sentDaysAgo: daysBetween(localDate(row.updated_at, context.timeZone), today),
          })),
        },
        isError: false,
      };
    }

    if (name === 'get_projects') {
      const filter = await customerFilter(db, ownerId, args.customer);
      if (filter.ids && filter.ids.length === 0) return { data: { today, error: `No customer matches "${String(args.customer)}".` }, isError: false };
      let query = db
        .from('pro_crm_projects')
        .select('id, display_id, customer_id, name, status, start_date, end_date')
        .eq('owner_id', ownerId)
        .order('end_date', { ascending: true, nullsFirst: false })
        .limit(30);
      if (args.includeFinished !== true) query = query.in('status', ['planned', 'in_progress', 'on_hold']);
      if (filter.ids) query = query.in('customer_id', filter.ids);
      const { data, error } = await query;
      if (error) return { data: { error: error.message }, isError: true };
      // Sort each project into one phase, then keep only the phase the question asked about.
      const phaseOf = (row: { status: string; start_date: string | null; end_date: string | null }) => {
        if (row.status === 'completed' || row.status === 'cancelled') return row.status;
        if (row.status === 'on_hold') return 'on_hold';
        // Dates decide: a start in the future is upcoming; a "planned" job whose start has passed is under way.
        if (row.start_date && row.start_date > today) return 'upcoming';
        if (row.status === 'planned' && !row.start_date) return 'upcoming';
        return 'in_progress';
      };
      const when = typeof args.when === 'string' ? args.when : 'all';
      const rows = (data ?? []).filter((row) => {
        const phase = phaseOf(row);
        if (when === 'upcoming') return phase === 'upcoming';
        if (when === 'in_progress') return phase === 'in_progress';
        if (when === 'finishing') return phase !== 'completed' && phase !== 'cancelled' && Boolean(row.end_date) && daysBetween(today, row.end_date!) <= 14;
        return true;
      });
      if (when === 'upcoming') rows.sort((a, b) => (a.start_date ?? '9999').localeCompare(b.start_date ?? '9999'));
      const names = await customerNames(db, ownerId, rows.map((row) => row.customer_id));
      const customersFound = [...new Set(rows.map((row) => names.get(row.customer_id)).filter(Boolean))];
      return {
        data: {
          today,
          ...(filter.ids && customersFound.length > 1
            ? { note: `Several customers match "${String(args.customer)}": ${customersFound.join(', ')}. Ask which one if it matters.` }
            : {}),
          when,
          count: rows.length,
          ...(rows.length === 0 ? { note: when === 'upcoming' ? 'No projects coming up.' : when === 'in_progress' ? 'No projects in progress.' : 'No projects found.' } : {}),
          projects: rows.map((row) => ({
            name: row.name,
            customer: names.get(row.customer_id) ?? 'Unknown customer',
            phase: phaseOf(row),
            status: row.status,
            daysUntilStart: row.start_date && row.start_date > today ? daysBetween(today, row.start_date) : null,
            start: row.start_date,
            finish: row.end_date,
            daysLeft: row.end_date ? daysBetween(today, row.end_date) : null,
            finishNote: row.end_date ? null : 'No end date set on this project.',
          })),
        },
        isError: false,
      };
    }

    const rawDay = typeof args.day === 'string' ? args.day : '';
    const day = resolveDay(rawDay, today);
    if (!day) {
      return { data: { today, error: `Could not tell which day "${rawDay}" is. Ask the pro for the date.` }, isError: false };
    }
    const dayInfo = { today, day, dayName: weekdayName(day), relative: day === today ? 'today' : day === addDays(today, 1) ? 'tomorrow' : null };

    const due = await maintenanceDue(db, ownerId, day);
    const { from, to } = dayRangeUtc(day);
    // Table added in 138_maintenance_visits; not in the generated types yet.
    const { data: visitRows } = await (db as unknown as CrmDb)
      .from('pro_crm_maintenance_visits')
      .select('id, customer_id, maintenance_plan_id, status, started_at')
      .eq('owner_id', ownerId)
      .gte('started_at', from)
      .lt('started_at', to)
      .neq('status', 'cancelled');
    const visits = ((visitRows ?? []) as VisitRow[]).filter((row) => localDate(row.started_at, context.timeZone) === day);

    if (name === 'get_maintenance_on') {
      const names = await customerNames(db, ownerId, [...due.map((plan) => plan.customer_id), ...visits.map((row) => row.customer_id)]);
      const next = due.length === 0 && visits.length === 0 ? await nextMaintenanceAfter(db, ownerId, day) : null;
      const nextName = next ? (await customerNames(db, ownerId, [next.plan.customer_id])).get(next.plan.customer_id) : null;
      return {
        data: {
          ...dayInfo,
          due: due.map((plan) => ({
            customer: names.get(plan.customer_id) ?? 'Unknown customer',
            plan: plan.name,
            frequency: plan.frequency,
            work: plan.scope_of_work ? redactForModel(plan.scope_of_work).slice(0, 160) : null,
          })),
          logged: visits.map((row) => ({
            customer: names.get(row.customer_id) ?? 'Unknown customer',
            status: row.status,
            started: localTime(row.started_at, context.timeZone),
          })),
          next: next ? { date: next.date, dayName: weekdayName(next.date), customer: nextName ?? 'Unknown customer', plan: next.plan.name } : null,
        },
        isError: false,
      };
    }

    // get_day_schedule
    const { data: ownedBusinesses } = await db.from('businesses').select('id').eq('owner_id', ownerId);
    const businessIds = (ownedBusinesses ?? []).map((row) => row.id);
    const [tasks, projects, invoices, bookings] = await Promise.all([
      db
        .from('pro_crm_tasks')
        .select('id, task_type, other_label, customer_id, meeting_with, start_at, end_at')
        .eq('owner_id', ownerId)
        .gte('start_at', from)
        .lt('start_at', to)
        .order('start_at'),
      db
        .from('pro_crm_projects')
        .select('id, customer_id, name, status, start_date, end_date')
        .eq('owner_id', ownerId)
        .in('status', ['planned', 'in_progress'])
        .lte('start_date', day)
        .or(`end_date.is.null,end_date.gte.${day}`)
        .limit(20),
      db
        .from('pro_crm_invoices')
        .select('id, invoice_number, display_id, customer_id, amount_cents, payment_applied_cents, status')
        .eq('owner_id', ownerId)
        .in('status', ['sent', 'partial', 'overdue'])
        .eq('due_date', day),
      // Visits homeowners booked on the pro's booking calendar.
      businessIds.length
        ? db
            .from('pro_estimate_bookings')
            .select('id, customer_user_id, guest_first_name, guest_last_name, service_name, slot_start_at, visit_city')
            .in('business_id', businessIds)
            .eq('status', 'confirmed')
            .gte('slot_start_at', from)
            .lt('slot_start_at', to)
            .order('slot_start_at')
        : Promise.resolve({ data: [] as { id: string; customer_user_id: string | null; guest_first_name: string | null; guest_last_name: string | null; service_name: string | null; slot_start_at: string; visit_city: string | null }[] }),
    ]);
    const dayTasks = (tasks.data ?? []).filter((row) => localDate(row.start_at, context.timeZone) === day);
    const dayBookings = (bookings.data ?? []).filter((row) => localDate(row.slot_start_at, context.timeZone) === day);
    // Signed-in customers who booked have their name on their profile, not on the booking.
    const bookedBy = await bookingProfileNames(db, dayBookings);
    const names = await customerNames(db, ownerId, [
      ...due.map((plan) => plan.customer_id),
      ...visits.map((row) => row.customer_id),
      ...dayTasks.map((row) => row.customer_id ?? ''),
      ...(projects.data ?? []).map((row) => row.customer_id),
      ...(invoices.data ?? []).map((row) => row.customer_id),
    ]);
    const taskLabel: Record<string, string> = {
      estimate_appointment: 'Estimate appointment',
      business_meeting: 'Meeting',
      follow_up: 'Follow-up',
    };
    return {
      data: {
        ...dayInfo,
        appointments: dayTasks.map((row) => ({
          time: localTime(row.start_at, context.timeZone),
          until: localTime(row.end_at, context.timeZone),
          what: taskLabel[row.task_type] ?? row.other_label ?? 'Appointment',
          with: (row.customer_id ? names.get(row.customer_id) : null) ?? row.meeting_with ?? null,
        })),
        visitRequests: dayBookings.map((row) => ({
          time: localTime(row.slot_start_at, context.timeZone),
          with: bookingPersonName(row, bookedBy),
          service: row.service_name,
          city: row.visit_city,
        })),
        maintenance: due.map((plan) => ({ customer: names.get(plan.customer_id) ?? 'Unknown customer', plan: plan.name })),
        maintenanceLogged: visits.length,
        projectsRunning: (projects.data ?? []).map((row) => ({
          name: row.name,
          customer: names.get(row.customer_id) ?? 'Unknown customer',
          finish: row.end_date,
        })),
        invoicesDue: (invoices.data ?? []).map((row) => ({
          number: row.invoice_number || row.display_id,
          customer: names.get(row.customer_id) ?? 'Unknown customer',
          balance: usd(Math.max(0, row.amount_cents - (row.payment_applied_cents ?? 0))),
        })),
      },
      isError: false,
    };
  } catch (error) {
    return { data: { error: error instanceof Error ? error.message : 'Could not read the CRM' }, isError: true };
  }
}
