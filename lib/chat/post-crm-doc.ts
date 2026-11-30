import { getTranslations } from 'next-intl/server';
import type { Json } from '@/lib/types/supabase';
import type { createServiceRoleClient } from '@/lib/supabase/server';
import type { ChatCrmEstimateShare, ChatCrmInvoiceShare } from '@/lib/types/chat';
import { ensureOwnerConversation } from '@/lib/chat/owner-thread';
import { fileChatDocOnPlace } from '@/lib/chat/chat-doc-place';
import { chatPushUrl, sendVisitorPushNotification } from '@/lib/services/pushNotificationService';
import { userLocale } from '@/lib/leads/referrals';

type Service = ReturnType<typeof createServiceRoleClient>;

export type ChatDocResult =
  | { posted: true; conversationId: string }
  /** no_account: the customer has no Hub account linked, so there is no chat to post in. */
  | { posted: false; reason: 'no_account' | 'no_business' | 'failed' };

/** First lines of an estimate for the in-chat card. */
export function estimateLinesPreview(lineItems: unknown): ChatCrmEstimateShare['lineItemsPreview'] {
  const lines = Array.isArray(lineItems) ? lineItems : [];
  return lines
    .flatMap((line) => {
      if (!line || typeof line !== 'object' || Array.isArray(line)) return [];
      const row = line as { product_or_service?: unknown; description?: unknown; amount_cents?: unknown };
      return [
        {
          product_or_service: typeof row.product_or_service === 'string' ? row.product_or_service : null,
          description: typeof row.description === 'string' ? row.description : null,
          amount_cents: typeof row.amount_cents === 'number' ? row.amount_cents : null,
        },
      ];
    })
    .slice(0, 4);
}

/** The Hub account of a CRM customer (their chat), or null when they never joined or linked. */
export async function customerChatUserId(service: Service, ownerId: string, customerId: string): Promise<string | null> {
  const { data } = await service
    .from('pro_crm_customers')
    .select('portal_user_id, owner_id')
    .eq('id', customerId)
    .maybeSingle();
  if (!data || data.owner_id !== ownerId) return null;
  return data.portal_user_id ?? null;
}

/**
 * Post an estimate or invoice as a card in the customer's Hub chat, from the pro's business.
 * Same card the chat's own "send estimate / invoice" makes: Approve on estimates, Pay on invoices.
 * The pro's note (if any) is the message text; otherwise the usual intro line.
 */
export async function postCrmDocToCustomerChat(
  service: Service,
  params: {
    ownerId: string;
    businessId: string | null;
    customerId: string;
    note?: string;
    doc:
      | { kind: 'estimate'; share: ChatCrmEstimateShare }
      | { kind: 'invoice'; share: ChatCrmInvoiceShare };
  }
): Promise<ChatDocResult> {
  const { ownerId, businessId, customerId, doc } = params;
  if (!businessId) return { posted: false, reason: 'no_business' };
  const customerUserId = await customerChatUserId(service, ownerId, customerId);
  if (!customerUserId) return { posted: false, reason: 'no_account' };

  try {
    const conversation = await ensureOwnerConversation(service, customerUserId);
    const locale = await userLocale(service, customerUserId);
    const t = await getTranslations({ locale, namespace: 'probot' });
    const amount = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(
      doc.share.amountCents / 100
    );
    const intro =
      doc.kind === 'estimate'
        ? t('crmEstimateCardIntro', { label: doc.share.estimateNumber, amount })
        : t(doc.share.kind === 'payment' ? 'crmPaymentCardIntro' : 'crmInvoiceCardIntro', {
            label: doc.share.invoiceNumber,
            amount,
          });
    const body = params.note?.trim() ? `${params.note.trim()}\n\n${intro}` : intro;

    const card: Record<string, unknown> = { ...doc.share };
    try {
      const place = await fileChatDocOnPlace(service, {
        ownerId,
        businessId,
        conversationId: conversation.id,
        doc: { kind: doc.kind, id: doc.kind === 'estimate' ? doc.share.estimateId : doc.share.invoiceId },
      });
      if (place) card.place = place;
    } catch (err) {
      console.error('[postCrmDocToCustomerChat] file on place', err);
    }

    const { error } = await service.from('probot_messages').insert({
      conversation_id: conversation.id,
      sender: 'admin',
      admin_sent_as: 'business',
      business_id: businessId,
      body,
      payload: (doc.kind === 'estimate' ? { crmEstimate: card } : { crmInvoice: card }) as unknown as Json,
    });
    if (error) throw new Error(error.message);
    await service.from('probot_conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversation.id);

    await sendVisitorPushNotification(
      conversation.id,
      doc.kind === 'estimate' ? 'New estimate' : 'New invoice',
      intro.slice(0, 80) + (intro.length > 80 ? '…' : ''),
      chatPushUrl(locale, 'personal')
    ).catch(() => undefined);

    return { posted: true, conversationId: conversation.id };
  } catch (err) {
    console.error('[postCrmDocToCustomerChat]', err);
    return { posted: false, reason: 'failed' };
  }
}
