import { findDocsPage } from '@/lib/docs/nav'
import { MAX_ANSWER_LINKS } from '@/lib/chat/proagent-policy'

/**
 * Action buttons under a ProBot answer: when the answer (or the question) is about a subject that has
 * a screen in the Hub, the answer ends with a button to it. Picked from words, no AI call.
 * Each kind of person gets their own button: a homeowner "Request a free estimate", a pro their Estimates.
 */

export type TopicAudience = 'guest' | 'customer' | 'pro' | 'admin'
type Lang = 'en' | 'es' | 'pt'
type Label = Record<Lang, string>
export interface TopicLink {
  label: string
  href: string
}

export { MAX_ANSWER_LINKS }

interface Topic {
  id: string
  match: RegExp
  links: Partial<Record<TopicAudience, { href: string; label: Label }>>
}

const ESTIMATE_REQUEST = {
  href: '/estimate',
  label: { en: 'Request a free estimate', es: 'Pedir estimado gratis', pt: 'Pedir orçamento grátis' },
}
const QUICK_FIX = { href: '/quick-repair', label: { en: 'Quick FIX', es: 'Quick FIX', pt: 'Quick FIX' } }
const FIND_PRO = { href: '/businesslist', label: { en: 'Find a pro', es: 'Buscar un pro', pt: 'Encontrar um pro' } }
const MY_PLACES = { href: '/myplaces', label: { en: 'My Places', es: 'Mis lugares', pt: 'Meus lugares' } }
const LIST_BUSINESS = {
  href: '/business/add',
  label: { en: 'List your business', es: 'Registrar tu negocio', pt: 'Cadastrar seu negócio' },
}
const PLANS = { href: '/subscription', label: { en: 'Plans', es: 'Planes', pt: 'Planos' } }
const DOCS = { href: '/docs', label: { en: 'Hub Docs', es: 'Hub Docs', pt: 'Hub Docs' } }

function crm(href: string, label: Label) {
  return { href, label }
}

/** Same buttons for a pro and the admin (who also runs the Hub's own books). */
function forPro(link: { href: string; label: Label }) {
  return { pro: link, admin: link }
}

const TOPICS: Topic[] = [
  {
    id: 'estimate',
    match: /\b(estimates?|quotes?|quoting|estimados?|presupuestos?|cotizaci\w*|or[çc]amentos?)\b/i,
    links: {
      guest: ESTIMATE_REQUEST,
      customer: ESTIMATE_REQUEST,
      ...forPro(crm('/crm/estimates', { en: 'Estimates', es: 'Estimados', pt: 'Orçamentos' })),
    },
  },
  {
    id: 'repair',
    match: /\b(repairs?|fix(?:ing)?|broken|leak(?:s|ing)?|quick fix|repara\w*|arreglar|consert\w*|quebrad[oa]s?|vazamento)\b/i,
    links: { guest: QUICK_FIX, customer: QUICK_FIX },
  },
  {
    id: 'find_pro',
    match: /\b(find|hire|hiring|search|book)\b[^.\n]{0,40}\b(pros?|contractors?|professionals?)\b|\b(local pros?|home-service pros?|directory|contratistas?|profesionales|profissionais)\b/i,
    links: { guest: FIND_PRO, customer: FIND_PRO },
  },
  {
    id: 'invoice',
    match: /\b(invoices?|invoicing|facturas?|faturas?)\b/i,
    links: {
      customer: MY_PLACES,
      ...forPro(crm('/crm/invoices', { en: 'Invoices', es: 'Facturas', pt: 'Faturas' })),
    },
  },
  {
    id: 'places',
    match: /\b(my places|home records?|records? organized|warrant(?:y|ies)|mis lugares|meus lugares)\b/i,
    links: { guest: MY_PLACES, customer: MY_PLACES },
  },
  {
    id: 'schedule',
    match: /\b(schedul\w*|calendar|appointments?|agenda|calendario|calendário)\b/i,
    links: forPro(crm('/crm/calendar', { en: 'Calendar', es: 'Calendario', pt: 'Calendário' })),
  },
  {
    id: 'customers',
    match: /\b(customers?|clients?|clientes?)\b/i,
    links: forPro(crm('/crm/customers', { en: 'Customers', es: 'Clientes', pt: 'Clientes' })),
  },
  {
    id: 'projects',
    match: /\b(projects?|jobs?|proyectos?|projetos?)\b/i,
    links: forPro(crm('/crm/projects', { en: 'Projects', es: 'Proyectos', pt: 'Projetos' })),
  },
  {
    id: 'expenses',
    match: /\b(expenses?|receipts?|gastos?|recibos?|despesas?)\b/i,
    links: forPro(crm('/crm/expenses', { en: 'Expenses', es: 'Gastos', pt: 'Despesas' })),
  },
  {
    id: 'maintenance',
    match: /\b(maintenance|mantenimiento|manutenção)\b/i,
    links: forPro(crm('/crm/maintenance', { en: 'Maintenance', es: 'Mantenimiento', pt: 'Manutenção' })),
  },
  {
    id: 'list_business',
    match: /\b(list (?:your|my|their) business|run (?:your|my|their) business|grow (?:your|my) business|pros can)\b/i,
    links: { guest: LIST_BUSINESS, customer: LIST_BUSINESS },
  },
  {
    id: 'plans',
    match: /\b(subscri\w*|upgrade|paid plans?|suscripci\w*|assinatura)\b/i,
    links: { guest: PLANS, customer: PLANS, pro: PLANS },
  },
  {
    id: 'probot_settings',
    match: /\b(playbook|probot settings|hub agents?)\b/i,
    links: { admin: crm('/crm/probot-settings', { en: 'ProBot settings', es: 'Ajustes de ProBot', pt: 'Ajustes do ProBot' }) },
  },
  {
    id: 'docs',
    match: /\b(docs|guides?|walkthrough|step-by-step|tutorial|gu[ií]as?)\b/i,
    links: { guest: DOCS, customer: DOCS, pro: DOCS, admin: DOCS },
  },
]

/** A Hub Docs path the model wrote ("/en/docs/crm/contacts", "/docs"). */
const DOCS_PATH = /(?<![\w/.])(?:\/(?:en|es|pt))?\/docs((?:\/[a-z0-9-]+)*)\/?(?![\w/])/gi

function docsLabel(slug: string, lang: Lang): string {
  const title = slug ? findDocsPage(slug)?.title : undefined
  return title ? `${DOCS.label[lang]}: ${title}`.slice(0, 80) : DOCS.label[lang]
}

/**
 * Docs paths in the answer become buttons, and the path in the text becomes the page's name,
 * so the answer never shows a bare "/docs" nobody can tap.
 */
export function docsLinksFromBody(body: string, locale: string | undefined): { body: string; links: TopicLink[] } {
  const lang: Lang = locale === 'es' || locale === 'pt' ? locale : 'en'
  const links: TopicLink[] = []
  const text = body.replace(DOCS_PATH, (_whole, rest: string) => {
    const slug = (rest ?? '').replace(/^\//, '').toLowerCase()
    const page = slug ? findDocsPage(slug) : undefined
    const href = page ? `/docs/${slug}` : '/docs'
    if (!links.some((link) => link.href === href)) links.push({ label: docsLabel(page ? slug : '', lang), href })
    return `**${page?.title ?? DOCS.label[lang]}**`
  })
  return { body: text, links }
}

/**
 * Buttons for the subjects in this answer, for this kind of person. Subjects in the question come first,
 * then the rest in the order the answer brings them up.
 */
export function topicLinks(input: {
  question: string
  reply: string
  audience: TopicAudience
  locale?: string
  /** Buttons already on the answer (from the tools): not repeated, and they count toward the limit. */
  existing?: TopicLink[]
}): TopicLink[] {
  const lang: Lang = input.locale === 'es' || input.locale === 'pt' ? input.locale : 'en'
  const ranked: { topic: Topic; rank: number }[] = []
  for (const [index, topic] of TOPICS.entries()) {
    if (!topic.links[input.audience]) continue
    if (topic.match.test(input.question)) {
      ranked.push({ topic, rank: index })
      continue
    }
    const at = input.reply.search(topic.match)
    if (at >= 0) ranked.push({ topic, rank: 1000 + at })
  }
  ranked.sort((a, b) => a.rank - b.rank)
  const existing = input.existing ?? []
  const out: TopicLink[] = []
  const taken = new Set(existing.map((link) => link.href.split('?')[0]))
  // The docs button stands in for a docs page button the answer already has.
  if (existing.some((link) => link.href.startsWith('/docs'))) taken.add('/docs')
  for (const { topic } of ranked) {
    if (existing.length + out.length >= MAX_ANSWER_LINKS) break
    const link = topic.links[input.audience]!
    if (taken.has(link.href)) continue
    taken.add(link.href)
    out.push({ label: link.label[lang], href: link.href })
  }
  return out
}

/** Who is asking: a pro on their business profile, the admin, a signed-in customer, or a guest. */
export function topicAudience(input: { isAdmin?: boolean; business?: boolean; signedIn?: boolean }): TopicAudience {
  if (input.isAdmin) return 'admin'
  if (input.business) return 'pro'
  return input.signedIn ? 'customer' : 'guest'
}
