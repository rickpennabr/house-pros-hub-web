import type { AgentPro } from '@/lib/agent/present';
import { PRO_ACTION_KINDS, type ChatCustomerCard, type ChatProAction, type ProAgentEstimateSummary, type ProAgentPayload, type ProAgentProCard } from '@/lib/types/chat';

export const PROAGENT_WRITE_TOOL = 'create_estimate';

/** Most buttons under one ProBot answer. */
export const MAX_ANSWER_LINKS = 4;

/** Pages a button under a ProBot answer may open: CRM screens and a few public pages. */
export const ANSWER_LINK_HREF =
  /^\/(?:crm\/[\w/-]+(?:\?q=[\w%.~*!()+-]{1,240})?|estimate|quick-repair|businesslist|myplaces|business\/add|subscription|help|docs(?:\/[a-z0-9-]+)*)$/;

export function toolNeedsHomeownerConfirm(name: string): boolean {
  return name === PROAGENT_WRITE_TOOL;
}

/** Fill only the empty description. Every other field has to come from the homeowner. */
export function normalizeEstimateArgs(raw: Record<string, unknown>): Record<string, unknown> {
  const next = { ...raw };
  if (typeof next.state === 'string') next.state = next.state.trim().toUpperCase();
  if (next.projectDescription == null) next.projectDescription = '';
  return next;
}

export function publicProCard(pro: AgentPro, locale: string): ProAgentProCard {
  const safeLocale = locale === 'es' || locale === 'pt' ? locale : 'en';
  return {
    id: pro.id,
    name: pro.name,
    category: pro.category,
    city: pro.city,
    state: pro.state,
    profileUrl: pro.profileUrl.replace('/en/business/', `/${safeLocale}/business/`),
  };
}

export function estimateSummary(data: Record<string, unknown>): ProAgentEstimateSummary {
  const trades = Array.isArray(data.trades) ? data.trades.filter((item): item is string => typeof item === 'string') : [];
  return {
    firstName: typeof data.firstName === 'string' ? data.firstName : '',
    lastName: typeof data.lastName === 'string' ? data.lastName : '',
    streetAddress: typeof data.streetAddress === 'string' ? data.streetAddress : '',
    city: typeof data.city === 'string' ? data.city : '',
    state: typeof data.state === 'string' ? data.state : '',
    trades,
    budgetRange: typeof data.budgetRange === 'string' ? data.budgetRange : '',
    timeline: typeof data.timeline === 'string' ? data.timeline : '',
    projectType: typeof data.projectType === 'string' ? data.projectType : '',
    description: typeof data.projectDescription === 'string' ? data.projectDescription : '',
    photos: asStringArray(data.projectImages),
  };
}

export function directoryToolInput(name: string, args: Record<string, unknown>): Record<string, unknown> {
  if (name === 'search_pros') {
    return {
      search: typeof args.search === 'string' ? args.search : '',
      category: typeof args.category === 'string' ? args.category : '',
      city: typeof args.city === 'string' ? args.city : '',
    };
  }
  if (name === 'get_pro') return { id: typeof args.id === 'string' ? args.id : '' };
  return {};
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function asProCard(value: unknown): ProAgentProCard | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || typeof row.name !== 'string' || typeof row.profileUrl !== 'string') return null;
  return {
    id: row.id,
    name: row.name,
    category: typeof row.category === 'string' ? row.category : null,
    city: typeof row.city === 'string' ? row.city : null,
    state: typeof row.state === 'string' ? row.state : null,
    profileUrl: row.profileUrl,
  };
}

function asSummary(value: unknown): ProAgentEstimateSummary | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (typeof row.firstName !== 'string' || typeof row.city !== 'string') return null;
  return {
    firstName: row.firstName,
    lastName: typeof row.lastName === 'string' ? row.lastName : '',
    streetAddress: typeof row.streetAddress === 'string' ? row.streetAddress : '',
    city: row.city,
    state: typeof row.state === 'string' ? row.state : '',
    trades: asStringArray(row.trades),
    budgetRange: typeof row.budgetRange === 'string' ? row.budgetRange : '',
    timeline: typeof row.timeline === 'string' ? row.timeline : '',
    projectType: typeof row.projectType === 'string' ? row.projectType : '',
    description: typeof row.description === 'string' ? row.description : '',
    // Shown as pictures: secure links only.
    photos: asStringArray(row.photos).filter((url) => url.startsWith('https://')).slice(0, 5),
  };
}

function asDocPlace(value: unknown): { id: string; name: string } | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || !row.id) return null;
  return { id: row.id, name: typeof row.name === 'string' ? row.name : '' };
}

function asCrmInvoice(value: unknown): ProAgentPayload['crmInvoice'] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.token !== 'string' || !row.token || typeof row.invoiceId !== 'string') return null;
  return {
    token: row.token,
    invoiceId: row.invoiceId,
    invoiceNumber: typeof row.invoiceNumber === 'string' ? row.invoiceNumber : row.invoiceId.slice(0, 8),
    amountCents: typeof row.amountCents === 'number' ? row.amountCents : 0,
    dueDate: typeof row.dueDate === 'string' ? row.dueDate : null,
    kind: row.kind === 'payment' ? 'payment' : 'invoice',
    place: asDocPlace(row.place),
  };
}

function asCrmEstimate(value: unknown): ProAgentPayload['crmEstimate'] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.token !== 'string' || !row.token.trim()) return null;
  if (typeof row.estimateId !== 'string' || !row.estimateId.trim()) return null;
  if (typeof row.viewUrl !== 'string' || !row.viewUrl.trim()) return null;
  const status =
    row.status === 'draft' || row.status === 'sent' || row.status === 'accepted' || row.status === 'declined'
      ? row.status
      : 'sent';
  const lineItemsPreview = Array.isArray(row.lineItemsPreview)
    ? row.lineItemsPreview
        .filter((line): line is Record<string, unknown> => Boolean(line) && typeof line === 'object')
        .slice(0, 6)
        .map((line) => ({
          product_or_service: typeof line.product_or_service === 'string' ? line.product_or_service : null,
          description: typeof line.description === 'string' ? line.description : null,
          amount_cents: typeof line.amount_cents === 'number' ? line.amount_cents : null,
        }))
    : undefined;
  return {
    token: row.token,
    estimateId: row.estimateId,
    estimateNumber: typeof row.estimateNumber === 'string' ? row.estimateNumber : row.estimateId.slice(0, 8),
    amountCents: typeof row.amountCents === 'number' ? row.amountCents : 0,
    depositCents: typeof row.depositCents === 'number' ? row.depositCents : 0,
    status,
    validUntilDate: typeof row.validUntilDate === 'string' ? row.validUntilDate : null,
    businessName: typeof row.businessName === 'string' ? row.businessName : null,
    businessLogo: typeof row.businessLogo === 'string' ? row.businessLogo : null,
    viewUrl: row.viewUrl,
    lineItemsPreview,
    approvedAt: typeof row.approvedAt === 'string' ? row.approvedAt : undefined,
    depositPaymentUrl: typeof row.depositPaymentUrl === 'string' ? row.depositPaymentUrl : null,
    place: asDocPlace(row.place),
  };
}

/** A stored contact card: strings only, a few addresses at most. */
function asCustomerCard(value: unknown): ChatCustomerCard | null {
  if (!value || typeof value !== 'object') return null;
  const card = value as Record<string, unknown>;
  const text = (field: unknown, max: number) => (typeof field === 'string' && field.trim() ? field.trim().slice(0, max) : undefined);
  const customerId = text(card.customerId, 64);
  const name = text(card.name, 120);
  if (!customerId || !name) return null;
  const addresses = Array.isArray(card.addresses)
    ? card.addresses
        .map((item) => (item && typeof item === 'object' ? (item as Record<string, unknown>) : null))
        .filter((item): item is Record<string, unknown> => !!item && !!text(item.address, 200))
        .slice(0, 6)
        .map((item) => ({ label: text(item.label, 60) ?? '', address: text(item.address, 200)! }))
    : [];
  const company = text(card.company, 120);
  const phone = text(card.phone, 40);
  const mobile = text(card.mobile, 40);
  const email = text(card.email, 160);
  return {
    customerId,
    name,
    ...(company ? { company } : {}),
    ...(phone ? { phone } : {}),
    ...(mobile ? { mobile } : {}),
    ...(email ? { email } : {}),
    addresses,
  };
}

/**
 * PUT on any card (an update). PATCH only on an invoice change or an appointment card, DELETE only on
 * an appointment card, each on its own record: a stored card cannot turn into some other change.
 */
function asMethod(kind: ChatProAction['kind'], url: string, method: unknown): { method: NonNullable<ChatProAction['method']> } | null {
  if (method === 'PUT') return { method };
  if (kind === 'edit_document') return method === 'PATCH' && /^\/api\/crm\/invoices\/[\w-]+$/.test(url) ? { method } : null;
  if (kind === 'finish_visit') return method === 'PATCH' && /^\/api\/crm\/maintenance\/visits\/[\w-]+$/.test(url) ? { method } : null;
  if (kind !== 'change_appointment') return null;
  if (method === 'PATCH' && /^\/api\/crm\/(bookings|tasks)\/[\w-]+$/.test(url)) return { method };
  if (method === 'DELETE' && /^\/api\/crm\/tasks\/[\w-]+$/.test(url)) return { method };
  return null;
}

/** A card's Undo, kept only when it calls the pro's own CRM API. */
function asUndo(value: unknown): { undo: NonNullable<ChatProAction['undo']> } | null {
  if (!value || typeof value !== 'object') return null;
  const undo = value as Record<string, unknown>;
  if (typeof undo.url !== 'string' || !undo.url.startsWith('/api/crm/')) return null;
  if (undo.key !== 'ids' && undo.key !== 'recurringIds') return null;
  return { undo: { url: undo.url, key: undo.key } };
}

export function parseAgentPayload(value: unknown): ProAgentPayload | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const payload: ProAgentPayload = {};
  if (Array.isArray(row.pros)) {
    const pros = row.pros.map(asProCard).filter((pro): pro is ProAgentProCard => pro !== null);
    if (pros.length) payload.pros = pros.slice(0, 3);
  }
  if (row.confirm && typeof row.confirm === 'object') {
    const confirm = row.confirm as Record<string, unknown>;
    const summary = asSummary(confirm.summary);
    if (typeof confirm.stepId === 'string' && summary) {
      payload.confirm = { stepId: confirm.stepId, summary };
    }
  }
  if (row.confirmed === true) payload.confirmed = true;
  const crmInvoice = asCrmInvoice(row.crmInvoice);
  if (crmInvoice) payload.crmInvoice = crmInvoice;
  const crmEstimate = asCrmEstimate(row.crmEstimate);
  if (crmEstimate) payload.crmEstimate = crmEstimate;
  const customerCard = asCustomerCard(row.customerCard);
  if (customerCard) payload.customerCard = customerCard;
  if (row.placeShare && typeof row.placeShare === 'object') {
    const share = row.placeShare as Record<string, unknown>;
    if (typeof share.placeId === 'string') {
      payload.placeShare = {
        placeId: share.placeId,
        name: typeof share.name === 'string' ? share.name : '',
        address: typeof share.address === 'string' ? share.address : '',
        ...(typeof share.crmCustomerId === 'string' ? { crmCustomerId: share.crmCustomerId } : {}),
      };
    }
  }
  if (row.leadOffer && typeof row.leadOffer === 'object') {
    const lead = row.leadOffer as Record<string, unknown>;
    const text = (value: unknown) => (typeof value === 'string' ? value : '');
    const statuses = ['offered', 'accepted', 'declined', 'cancelled', 'expired'] as const;
    if (typeof lead.referralId === 'string') {
      payload.leadOffer = {
        referralId: lead.referralId,
        projectType: text(lead.projectType),
        area: text(lead.area),
        description: text(lead.description),
        budget: text(lead.budget),
        timeline: text(lead.timeline),
        photoCount: typeof lead.photoCount === 'number' ? lead.photoCount : 0,
        status: statuses.includes(lead.status as (typeof statuses)[number]) ? (lead.status as (typeof statuses)[number]) : 'offered',
        ...(typeof lead.crmCustomerId === 'string' ? { crmCustomerId: lead.crmCustomerId } : {}),
        ...(typeof lead.customerName === 'string' ? { customerName: lead.customerName } : {}),
      };
    }
  }
  if (row.bookingInvite && typeof row.bookingInvite === 'object') {
    const invite = row.bookingInvite as Record<string, unknown>;
    if (typeof invite.businessId === 'string') {
      payload.bookingInvite = {
        businessId: invite.businessId,
        businessName: typeof invite.businessName === 'string' ? invite.businessName : '',
      };
    }
  }
  if (row.placeLinked && typeof row.placeLinked === 'object') {
    const linked = row.placeLinked as Record<string, unknown>;
    if (typeof linked.placeId === 'string') {
      payload.placeLinked = { placeId: linked.placeId, name: typeof linked.name === 'string' ? linked.name : '' };
    }
  }
  if (row.plantId && typeof row.plantId === 'object') {
    const plant = row.plantId as Record<string, unknown>;
    if (typeof plant.photoUrl === 'string' && plant.photoUrl) {
      payload.plantId = {
        photoUrl: plant.photoUrl,
        commonName: typeof plant.commonName === 'string' ? plant.commonName : '',
        scientificName: typeof plant.scientificName === 'string' ? plant.scientificName : '',
        confidence: plant.confidence === 'high' || plant.confidence === 'medium' ? plant.confidence : 'low',
        ...(typeof plant.correctedTo === 'string' && plant.correctedTo ? { correctedTo: plant.correctedTo } : {}),
      };
    }
  }
  if (row.feedback === 'up' || row.feedback === 'down') payload.feedback = row.feedback;
  if (row.plansCard === true) payload.plansCard = true;
  if (row.proAction && typeof row.proAction === 'object') {
    const action = row.proAction as Record<string, unknown>;
    const kind = PRO_ACTION_KINDS.find((value) => value === action.kind);
    if (kind && typeof action.url === 'string' && action.url.startsWith('/api/crm/')) {
      payload.proAction = {
        kind,
        title: typeof action.title === 'string' ? action.title : '',
        lines: Array.isArray(action.lines) ? action.lines.filter((line): line is string => typeof line === 'string').slice(0, 5) : [],
        url: action.url,
        ...(asMethod(kind, action.url, action.method) ?? {}),
        body: action.body && typeof action.body === 'object' && !Array.isArray(action.body) ? (action.body as Record<string, unknown>) : {},
        ...(typeof action.openUrl === 'string' && action.openUrl.startsWith('/') ? { openUrl: action.openUrl } : {}),
        ...(action.done === true ? { done: true } : {}),
        ...(asUndo(action.undo) ?? {}),
      };
    }
  }
  if (Array.isArray(row.links)) {
    const links = row.links
      .filter((item): item is { label: string; href: string } =>
        Boolean(item) && typeof item.label === 'string' && typeof item.href === 'string' && ANSWER_LINK_HREF.test(item.href))
      .slice(0, MAX_ANSWER_LINKS);
    if (links.length) payload.links = links.map((item) => ({ label: item.label.slice(0, 80), href: item.href }));
  }
  if (row.expenseDraft && typeof row.expenseDraft === 'object') {
    const draft = row.expenseDraft as Record<string, unknown>;
    const text = (value: unknown) => (typeof value === 'string' ? value : '');
    if (typeof draft.receiptUrl === 'string' && draft.receiptUrl) {
      payload.expenseDraft = {
        vendor: text(draft.vendor),
        amountCents: typeof draft.amountCents === 'number' ? draft.amountCents : 0,
        date: text(draft.date),
        category: text(draft.category) || 'Materials',
        description: text(draft.description),
        receiptUrl: draft.receiptUrl,
        ...(typeof draft.savedExpenseId === 'string' ? { savedExpenseId: draft.savedExpenseId } : {}),
      };
    }
  }
  if (Array.isArray(row.suggestions)) {
    const suggestions = row.suggestions.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, 3);
    if (suggestions.length) payload.suggestions = suggestions.map((item) => item.slice(0, 120));
  }
  if (row.forwarded === true) payload.forwarded = true;
  // ProBot's morning cards (lib/probot/morning.ts): written by the server, so the shape is checked, not rebuilt.
  if (row.followup && typeof row.followup === 'object') {
    const card = row.followup as Record<string, unknown>;
    const kinds = ['invoice_unpaid', 'estimate_waiting', 'estimate_accepted', 'project_finishing', 'project_starting', 'deposit_paid', 'project_completed'];
    const statuses = ['open', 'snoozed', 'sent', 'done'];
    if (
      typeof card.followupId === 'string' &&
      typeof card.documentId === 'string' &&
      kinds.includes(card.kind as string) &&
      statuses.includes(card.status as string)
    ) {
      payload.followup = {
        ...(card as unknown as NonNullable<ProAgentPayload['followup']>),
        documentNumber: typeof card.documentNumber === 'string' ? card.documentNumber : '',
        customerName: typeof card.customerName === 'string' ? card.customerName : '',
        customerPhone: typeof card.customerPhone === 'string' ? card.customerPhone : null,
        amountCents: typeof card.amountCents === 'number' ? card.amountCents : 0,
        waitingDays: typeof card.waitingDays === 'number' ? card.waitingDays : 0,
        followedUpBefore: card.followedUpBefore === true,
      };
    }
  }
  if (row.morningBrief && typeof row.morningBrief === 'object') {
    const brief = row.morningBrief as Record<string, unknown>;
    if (typeof brief.date === 'string') {
      payload.morningBrief = {
        date: brief.date,
        ...(brief.locale === 'en' || brief.locale === 'es' || brief.locale === 'pt' ? { locale: brief.locale } : {}),
      };
    }
  }
  if (!payload.pros && !payload.customerCard && !payload.confirm && !payload.confirmed && !payload.crmEstimate && !payload.crmInvoice && !payload.placeShare && !payload.leadOffer && !payload.bookingInvite && !payload.placeLinked && !payload.plantId && !payload.feedback && !payload.suggestions && !payload.expenseDraft && !payload.proAction && !payload.links && !payload.forwarded && !payload.followup && !payload.morningBrief && !payload.plansCard) return null;
  return payload;
}

export function agentStepLabel(toolName: string, status: string): string {
  if (toolName === 'create_estimate' && status === 'needs_confirm') return 'Waiting for the homeowner to confirm';
  if (toolName === 'create_estimate' && status === 'confirmed') return 'Estimate filed';
  if (toolName === 'search_pros' && status === 'ok') return 'Searched pros';
  if (toolName === 'get_pro' && status === 'ok') return 'Read a pro';
  if (toolName === 'list_categories' && status === 'ok') return 'Listed categories';
  if (status === 'failed') return 'Step failed';
  if (status === 'fallback') return 'Used the fallback reply';
  return toolName;
}
