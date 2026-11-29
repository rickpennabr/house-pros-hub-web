'use client';

import { useEffect, useRef } from 'react';
import { createClient } from '@/lib/supabase/client';

/** Fallback poll while realtime has not delivered anything yet (guests, or before migration 195). */
const FALLBACK_POLL_MS = 20_000;
/** Safety poll once realtime has proven it delivers to this browser. */
const LIVE_POLL_MS = 60_000;

/**
 * Keep an open chat thread current.
 * Supabase realtime sends new messages to the admin, pros (their business's chats) and signed-in
 * customers (their own chats). Guests cannot receive it, so a poll runs too; it pauses while the tab
 * is hidden and slows to once a minute after the first realtime message arrives.
 */
export function useChatThreadRefresh(
  conversationId: string | null | undefined,
  enabled: boolean,
  onRefresh: () => void
): void {
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    if (!enabled || !conversationId) return;

    let intervalId: ReturnType<typeof setInterval> | null = null;
    /** Realtime delivered at least one message here, so the poll is only a safety net. */
    let live = false;
    const supabase = createClient();

    const stop = () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const start = () => {
      stop();
      if (document.visibilityState !== 'visible') return;
      intervalId = setInterval(() => {
        if (document.visibilityState === 'visible') onRefreshRef.current();
      }, live ? LIVE_POLL_MS : FALLBACK_POLL_MS);
    };

    const channel = supabase
      .channel(`chat-thread:${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'probot_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => {
          onRefreshRef.current();
          if (!live) {
            live = true;
            start();
          }
        }
      )
      .subscribe();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        onRefreshRef.current();
        start();
      } else {
        stop();
      }
    };

    start();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      supabase.removeChannel(channel);
    };
  }, [conversationId, enabled]);
}
