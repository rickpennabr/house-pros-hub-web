/**
 * "Show me the plans", "how much is the subscription": ProBot answers with the plan cards right in
 * the chat, a fixed reply with no AI call (it works even when today's answers are used up).
 * Only clear questions about the Hub's own plans match; a maintenance plan, a floor plan or a
 * payment plan does not.
 */

function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const OTHER_PLANS = /\b(maintenance|mantenimiento|manutencao|floor|piso|planta|payment|pago|pagamento|project|proyecto|projeto|meal|lesson|treatment)\b/;

const ASKS = [
  // English
  /\b(show|see|view|compare|open)( me)?( the| your| hub| probot)? (plans|pricing|prices)\b/,
  /\bwhat (are the )?(plans|pricing)\b/,
  /\b(hub|probot|paid|pro|subscription) (plans?|pricing)\b/,
  /\bplans? (and|&) (pricing|prices)\b/,
  /\b(subscription|subscriptions|subscribe|pricing)\b/,
  /\bupgrade (my )?(plan|account|subscription)\b/,
  /^plans?$/,
  // Spanish
  /\b(muestrame|ver|mostrar|cuales son)( los)? planes\b/,
  /\b(suscripcion|suscribirme|suscribir)\b/,
  /\bprecios? de (los )?planes\b/,
  /^planes$/,
  // Portuguese
  /\b(mostre|mostra|ver|quais sao)( os)? planos\b/,
  /\b(assinatura|assinar)\b/,
  /\bprecos? dos planos\b/,
  /^planos$/,
];

export function isPlansRequest(body: string): boolean {
  const text = plain(body);
  if (!text || text.length > 80) return false;
  if (OTHER_PLANS.test(text)) return false;
  return ASKS.some((pattern) => pattern.test(text));
}

/** What the Subscribe button sends to ProBot. */
export const SHOW_PLANS_MESSAGE: Record<'en' | 'es' | 'pt', string> = {
  en: 'Show me the plans',
  es: 'Muéstrame los planes',
  pt: 'Mostre os planos',
};

export const PLANS_REPLY: Record<'en' | 'es' | 'pt', string> = {
  en: 'Here are the House Pros Hub plans. Pick one right here, or open the plans page for every detail.',
  es: 'Estos son los planes de House Pros Hub. Elige uno aquí mismo, o abre la página de planes para ver cada detalle.',
  pt: 'Estes são os planos do House Pros Hub. Escolha um aqui mesmo, ou abra a página de planos para ver cada detalhe.',
};
