'use client';

import { useCallback, useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react';
import type { useRouter } from 'next/navigation';
import type { ChatCrmDocKind } from '@/components/chat/ChatCrmDocPicker';
import type { QuickDocKind } from '@/components/chat/ChatQuickDocComposer';
import { createEstimateShare, createInvoiceShare, type SharedCrmDoc } from '@/lib/chat/crm-doc-share';
import type { ChatAttachment, ChatBookingInvite, ChatCrmEstimateShare, ChatCrmInvoiceShare, ChatMessage } from '@/lib/types/chat';

/** Pro replying in a customer chat (same as ProBotChatArea's sendAdminReply). */
export type SendAdminReply = (
  body: string,
  attachments?: ChatAttachment[],
  payload?: { crmEstimate?: ChatCrmEstimateShare; crmInvoice?: ChatCrmInvoiceShare; bookingInvite?: ChatBookingInvite }
) => Promise<boolean>;

type CrmAddState = { status: 'idle' | 'adding' | 'done' | 'error'; error?: string; conversationId?: string };

/**
 * Pro view: CRM documents in a customer chat. Estimates, invoices and payment requests are posted as
 * cards; the customer is added to the CRM first when missing; the full CRM editor brings the pro back
 * here and the saved document is posted once.
 */
export function useChatCrmDocs({
  messages,
  setMessages,
  sendAdminReply,
  t,
  crmCustomerId,
  setCrmCustomerId,
  setCrmAdd,
  adminViewingConversation,
  refreshOpenThread,
  selectedContact,
  locale,
  router,
  autoShareDoc,
  isProReplying,
  isContractor,
  sending,
  onAutoShareDone,
  setError,
}: {
  messages: ChatMessage[];
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  sendAdminReply: SendAdminReply;
  t: (key: string, values?: Record<string, string | number>) => string;
  crmCustomerId: string | null;
  setCrmCustomerId: (id: string | null) => void;
  setCrmAdd: (state: CrmAddState) => void;
  adminViewingConversation: { id: string } | null | undefined;
  refreshOpenThread: () => void;
  selectedContact: { id: string; slug?: string } | null;
  locale: string;
  router: ReturnType<typeof useRouter>;
  autoShareDoc?: { kind: QuickDocKind; id: string } | null;
  isProReplying: boolean;
  isContractor?: boolean;
  sending: boolean;
  onAutoShareDone?: () => void;
  setError: (message: string | null) => void;
}) {
  const handleCrmEstimateApproved = useCallback(
    (messageId: string, next: ChatCrmEstimateShare) => {
      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== messageId) return msg;
          return {
            ...msg,
            payload: {
              ...(msg.payload ?? {}),
              crmEstimate: next,
            },
          };
        })
      );
    },
    []
  );

  /** Post a CRM document as a card: estimates get Approve, invoices and payment requests get Pay. */
  const sendCrmDocLink = useCallback(
    async (kind: ChatCrmDocKind, doc: SharedCrmDoc) => {
      const amount = new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: 'USD',
      }).format(doc.amountCents / 100);
      let sent: boolean;
      if (kind === 'estimate' && doc.estimateShare) {
        sent = await sendAdminReply(t('crmEstimateCardIntro', { label: doc.label, amount }), undefined, {
          crmEstimate: doc.estimateShare,
        });
      } else if (doc.invoiceShare) {
        sent = await sendAdminReply(
          t(kind === 'payment' ? 'crmPaymentCardIntro' : 'crmInvoiceCardIntro', { label: doc.label, amount }),
          undefined,
          { crmInvoice: doc.invoiceShare }
        );
      } else {
        const body =
          kind === 'payment'
            ? t('crmPaymentMessage', { label: doc.label, amount, url: doc.url })
            : t('crmInvoiceMessage', { label: doc.label, amount, url: doc.url });
        sent = await sendAdminReply(body);
      }
      if (!sent) throw new Error(t('crmDocShareFailed'));
      // The chat card is out; an email copy follows so the customer can also approve or pay from their inbox.
      // A customer with no email just gets the chat card.
      const emailPath = doc.estimateShare
        ? `estimates/${encodeURIComponent(doc.estimateShare.estimateId)}`
        : doc.invoiceShare
          ? `invoices/${encodeURIComponent(doc.invoiceShare.invoiceId)}`
          : null;
      if (emailPath) {
        void fetch(`/api/crm/${emailPath}/send`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channels: ['email'] }),
        }).catch(() => undefined);
      }
    },
    [sendAdminReply, t]
  );

  /** The open chat's CRM customer. Documents need one, so the customer is added to the CRM first when missing. */
  const ensureCrmCustomerId = useCallback(async (): Promise<string> => {
    if (crmCustomerId) {
      const res = await fetch(`/api/crm/customers/${encodeURIComponent(crmCustomerId)}/billable`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(typeof data.error === 'string' ? data.error : t('crmComposerFailed'));
      }
      return crmCustomerId;
    }
    const conversationIdToAdd = adminViewingConversation?.id;
    if (!conversationIdToAdd) throw new Error(t('crmDocShareFailed'));
    const res = await fetch('/api/chat/place-share', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: conversationIdToAdd }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || typeof data.customerId !== 'string') {
      throw new Error(typeof data.error === 'string' ? data.error : t('placeShareFailed'));
    }
    setCrmCustomerId(data.customerId);
    setCrmAdd({ status: 'done', conversationId: conversationIdToAdd });
    void refreshOpenThread();
    return data.customerId;
  }, [crmCustomerId, adminViewingConversation?.id, t, refreshOpenThread]);

  const shareCrmDocById = useCallback(
    async (kind: QuickDocKind, id: string) => {
      const shared =
        kind === 'estimate'
          ? await createEstimateShare(id)
          : await createInvoiceShare(id, kind === 'payment' ? 'payment' : 'invoice');
      await sendCrmDocLink(kind, shared);
    },
    [sendCrmDocLink]
  );

  /** Full CRM editor; it brings the pro back to this chat, which then posts the saved document. */
  /** The house the customer shared most recently in this chat; new estimates and invoices start on it. */
  const sharedPlaceId = useMemo(() => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index];
      if (message.sender === 'visitor' && message.payload?.placeShare?.placeId) return message.payload.placeShare.placeId;
    }
    return null;
  }, [messages]);

  const openCrmEditor = useCallback(
    async (kind: QuickDocKind) => {
      const customerId = await ensureCrmCustomerId();
      const contactKey = selectedContact?.slug ?? selectedContact?.id ?? '';
      const returnTo = `/${locale}/probot?contact=${encodeURIComponent(contactKey)}${kind === 'payment' ? '&docKind=payment' : ''}`;
      router.push(
        kind === 'estimate'
          ? `/${locale}/crm/estimates?new=1&customerId=${encodeURIComponent(customerId)}&returnTo=${encodeURIComponent(returnTo)}`
          : `/${locale}/crm/invoices/new?customerId=${encodeURIComponent(customerId)}&returnTo=${encodeURIComponent(returnTo)}`
      );
    },
    [ensureCrmCustomerId, selectedContact?.slug, selectedContact?.id, locale, router]
  );

  // Back from the CRM editor: post the document that was just saved, once, as a card.
  const autoSharedDocRef = useRef<string | null>(null);
  useEffect(() => {
    if (!autoShareDoc || !isProReplying || !isContractor || !adminViewingConversation?.id || sending) return;
    const key = `${autoShareDoc.kind}:${autoShareDoc.id}`;
    if (autoSharedDocRef.current === key) return;
    autoSharedDocRef.current = key;
    shareCrmDocById(autoShareDoc.kind, autoShareDoc.id)
      .catch((err) => setError(err instanceof Error ? err.message : t('crmDocShareFailed')))
      .finally(() => onAutoShareDone?.());
  }, [autoShareDoc, isProReplying, isContractor, adminViewingConversation?.id, sending, shareCrmDocById, onAutoShareDone, t]);

  return { handleCrmEstimateApproved, sendCrmDocLink, ensureCrmCustomerId, shareCrmDocById, sharedPlaceId, openCrmEditor };
}
