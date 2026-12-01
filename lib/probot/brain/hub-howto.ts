/**
 * Is this message asking how to use the Hub? Then ProBot gets the Hub Docs guide (about 2,000
 * tokens); other messages go without it, so the free model quota lasts longer. Errs on the side of
 * attaching: a how-to question that also names any Hub screen or record counts.
 */

const HOW = /\b(how (?:do|can|should|would) (?:i|we|you)|how to|where (?:do|can|is|are|'s)|what does|teach me|show me how|step[- ]by[- ]step|tutorial|walk me through|help me (?:use|set ?up|add|create|send|find|change|turn)|c[oó]mo|d[oó]nde|ens[eé][nñ]ame|paso a paso|onde|me ensina|passo a passo)\b/i;

const HUB =
  /\b(hub|app|probot|pro ?bot|crm|docs?|estimates?|estimados?|presupuestos?|or[cç]amentos?|invoices?|facturas?|faturas?|calendar|calend[aá]rio|agenda|expenses?|gastos?|despesas?|my ?places|mis lugares|meus lugares|places?|customers?|clientes?|contacts?|contactos?|contatos?|projects?|proyectos?|projetos?|maintenance|mantenimiento|manuten[cç][aã]o|profile|perfil|account|cuenta|conta|settings?|configura\w*|button|bot[oó]n|bot[aã]o|menu|men[uú]|page|p[aá]gina|qr|subscription|suscripci[oó]n|assinatura|plan|plano|crew|equipo|equipe|mileage|trips?|viajes?|receipts?|recibos?|upload|subir|enviar|log ?in|sign ?(?:in|up)|password|contrase[nñ]a|senha|booking|reserva\w*|schedule|horario|hor[aá]rio|protrades|proquote|prodrive|plantcam|reminders?|recordatorios?|lembretes?|payments?|pagos?|pagamentos?|deposit|dep[oó]sito|sinal|statement|estado de cuenta|extrato|tab|aba|pesta[nñ]a|notifications?|notificaciones|notifica[cç][oõ]es)\b/i;

export function isHubHowTo(body: string, lastQuestion = ''): boolean {
  const text = body.trim();
  if (!text) return false;
  if (/\/docs\b|\/help\b|hub docs/i.test(text)) return true;
  if (HOW.test(text) && HUB.test(text)) return true;
  // A short follow-up ("and then?", "where is that?") to a how-to question keeps the guide.
  return text.length < 40 && Boolean(lastQuestion) && HOW.test(lastQuestion) && HUB.test(lastQuestion);
}
