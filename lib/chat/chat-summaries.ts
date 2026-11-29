import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types/supabase';

/**
 * One summary row per chat, computed in the database (migration 195) instead of downloading raw
 * messages and counting them in the API. Each loader returns null when the function is not there
 * yet, so callers can keep their old path until the migration runs.
 */

/** A business's chat with one customer (one probot_conversations row). */
export interface BusinessChatSummary {
  conversation_id: string;
  user_id: string | null;
  visitor_id: string;
  visitor_display_name: string | null;
  last_at: string;
  last_body: string | null;
  last_sender: string;
  last_read_at: string | null;
  last_attachments: unknown;
  first_visitor_body: string | null;
  first_visitor_at: string | null;
  /** Customer messages the business has not read. */
  unread: number;
}

/** A person's own chat with one business, or with ProBot when business_id is null. */
export interface PersonalChatSummary {
  business_id: string | null;
  last_at: string;
  last_body: string | null;
  last_sender: string;
  last_read_at: string | null;
  last_attachments: unknown;
  /** Replies (pro or ProBot) the person has not read. */
  unread: number;
}

type RpcResult = { data: unknown; error: { code?: string; message?: string } | null };
type RpcClient = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<RpcResult> };

function isMissingFunction(error: { code?: string; message?: string }): boolean {
  return error.code === 'PGRST202' || error.code === '42883' || /could not find the function/i.test(error.message ?? '');
}

async function callSummary<T>(db: SupabaseClient<Database>, fn: string, args: Record<string, unknown>): Promise<T[] | null> {
  // These functions are not in the generated Database types.
  const { data, error } = await (db as unknown as RpcClient).rpc(fn, args);
  if (error) {
    if (!isMissingFunction(error)) console.error(`${fn}:`, error.message);
    return null;
  }
  return (data ?? []) as T[];
}

/** Every chat a business has with its customers, newest first. Null before migration 195. */
export function loadBusinessChats(db: SupabaseClient<Database>, businessId: string): Promise<BusinessChatSummary[] | null> {
  return callSummary<BusinessChatSummary>(db, 'probot_business_chats', { p_business_id: businessId });
}

/** Every chat a person has (ProBot and each business), newest first. Null before migration 195. */
export function loadPersonalChats(db: SupabaseClient<Database>, userId: string): Promise<PersonalChatSummary[] | null> {
  return callSummary<PersonalChatSummary>(db, 'probot_personal_chats', { p_user_id: userId });
}
