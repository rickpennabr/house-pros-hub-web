'use client';

import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type { ChatMessage } from '@/lib/types/chat';

type CrmAddState = { status: 'idle' | 'adding' | 'done' | 'error'; error?: string; conversationId?: string };

/** Pro view: actions on the open customer chat (delete it, add the customer or a shared house to the CRM). */
export function useProThreadActions({
  adminViewingConversation,
  onConversationDeleted,
  t,
  refreshOpenThread,
  setMessages,
  setError,
  setDeletingChat,
  setConfirmDeleteChat,
  setCrmAdd,
  setCrmCustomerId,
}: {
  adminViewingConversation: { id: string } | null | undefined;
  onConversationDeleted?: (conversationId: string) => void;
  t: (key: string, values?: Record<string, string | number>) => string;
  refreshOpenThread: () => void;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  setError: (message: string | null) => void;
  setDeletingChat: (deleting: boolean) => void;
  setConfirmDeleteChat: (open: boolean) => void;
  setCrmAdd: (state: CrmAddState) => void;
  setCrmCustomerId: (id: string | null) => void;
}) {
  const deleteConversationForPro = useCallback(async () => {
    const conversationIdToDelete = adminViewingConversation?.id;
    if (!conversationIdToDelete) return;
    setDeletingChat(true);
    try {
      const res = await fetch(`/api/chat/contractor/conversations/delete?conversationId=${encodeURIComponent(conversationIdToDelete)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : t('deleteChatFailed'));
      setMessages([]);
      onConversationDeleted?.(conversationIdToDelete);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('deleteChatFailed'));
    } finally {
      setDeletingChat(false);
      setConfirmDeleteChat(false);
    }
  }, [adminViewingConversation?.id, onConversationDeleted, t]);

  const addConversationToCrm = useCallback(async () => {
    const conversationIdToAdd = adminViewingConversation?.id;
    if (!conversationIdToAdd) return;
    setCrmAdd({ status: 'adding', conversationId: conversationIdToAdd });
    try {
      const res = await fetch('/api/chat/place-share', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: conversationIdToAdd }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data.customerId !== 'string') throw new Error(typeof data.error === 'string' ? data.error : t('placeShareFailed'));
      setCrmAdd({ status: 'done', conversationId: conversationIdToAdd });
      setCrmCustomerId(data.customerId);
      void refreshOpenThread();
      if (typeof data.messageId === 'string') {
        setMessages((current) =>
          current.map((item) =>
            item.id === data.messageId && item.payload?.placeShare
              ? { ...item, payload: { ...item.payload, placeShare: { ...item.payload.placeShare, crmCustomerId: data.customerId } } }
              : item
          )
        );
      }
    } catch (err) {
      setCrmAdd({ status: 'error', conversationId: conversationIdToAdd, error: err instanceof Error ? err.message : t('placeShareFailed') });
    }
  }, [adminViewingConversation?.id, t, refreshOpenThread]);

  const addPlaceToCrm = useCallback(async (msg: ChatMessage) => {
    const res = await fetch('/api/chat/place-share', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId: msg.id }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || typeof data.customerId !== 'string') throw new Error(typeof data.error === 'string' ? data.error : t('placeShareFailed'));
    setMessages((current) =>
      current.map((item) =>
        item.id === msg.id && item.payload?.placeShare
          ? { ...item, payload: { ...item.payload, placeShare: { ...item.payload.placeShare, crmCustomerId: data.customerId } } }
          : item
      )
    );
    setCrmCustomerId(data.customerId);
    void refreshOpenThread();
  }, [t, refreshOpenThread]);

  return { deleteConversationForPro, addConversationToCrm, addPlaceToCrm };
}
