/**
 * ProBot estimate requests get what Quick FIX sends: the photos the homeowner put in the chat go
 * with the request, and for a repair the description is written from those photos. Server only.
 */
import { createServiceRoleClient } from '@/lib/supabase/server';
import { isOwnChatAttachmentUrl } from '@/lib/ai/read-attachment';
import { describeRepair, describeRepairConfigured, MAX_DESCRIBE_PHOTOS } from '@/lib/ai/describe-repair';
import { isMissingColumnError } from '@/lib/chat/probot-reply';
import type { ChatAttachment } from '@/lib/types/chat';

/** Most photos on one request (the estimate form allows 5). */
export const MAX_REQUEST_PHOTOS = 5;
/** How far back in the chat to look. */
const LOOKBACK_MESSAGES = 40;
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
/** Types the description model reads. */
const DESCRIBE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

interface Row {
  sender: string;
  attachments: unknown;
  payload: unknown;
}

function asAttachments(value: unknown): ChatAttachment[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is ChatAttachment =>
      Boolean(item) && typeof item === 'object' && typeof (item as ChatAttachment).url === 'string' && typeof (item as ChatAttachment).contentType === 'string'
  );
}

/** A ProBot reply whose estimate request was already sent: photos before it belonged to that one. */
function filedRequest(payload: unknown): boolean {
  return Boolean(payload) && typeof payload === 'object' && (payload as { confirmed?: unknown }).confirmed === true;
}

/**
 * Photos the homeowner sent in this chat since their last filed request, oldest first, up to 5.
 * Only files in our own chat-attachments bucket.
 */
export async function recentChatPhotos(conversationId: string, chatId?: string | null): Promise<ChatAttachment[]> {
  const supabase = createServiceRoleClient();
  const query = () =>
    supabase
      .from('probot_messages')
      .select('sender, attachments, payload')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(LOOKBACK_MESSAGES);
  let result = chatId ? await query().eq('chat_id', chatId) : await query();
  // Before migration 180 there is no chat_id: one thread per conversation.
  if (chatId && isMissingColumnError(result.error)) result = await query();
  if (result.error || !result.data) return [];

  const photos: ChatAttachment[] = [];
  for (const row of result.data as Row[]) {
    if (row.sender !== 'user') {
      if (filedRequest(row.payload)) break;
      continue;
    }
    // Newest first here; reversed below.
    for (const att of asAttachments(row.attachments).reverse()) {
      if (!PHOTO_TYPES.has(att.contentType) || !isOwnChatAttachmentUrl(att.url)) continue;
      if (photos.some((photo) => photo.url === att.url)) continue;
      photos.push(att);
    }
    if (photos.length >= MAX_REQUEST_PHOTOS) break;
  }
  return photos.slice(0, MAX_REQUEST_PHOTOS).reverse();
}

/**
 * Quick FIX's description, written from the photos (first person, what is broken and where),
 * keeping the facts ProBot already gathered. Null when it cannot (no AI key, no readable photo).
 */
export async function repairDescriptionFromPhotos(
  photos: ChatAttachment[],
  draft: string,
  locale?: string
): Promise<string | null> {
  if (!describeRepairConfigured()) return null;
  const readable = photos.filter((photo) => DESCRIBE_TYPES.has(photo.contentType)).slice(-MAX_DESCRIBE_PHOTOS);
  if (readable.length === 0) return null;
  try {
    const images = (
      await Promise.all(
        readable.map(async (photo) => {
          const response = await fetch(photo.url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
          if (!response.ok) return null;
          const data = Buffer.from(await response.arrayBuffer());
          return data.byteLength > 0 && data.byteLength <= MAX_PHOTO_BYTES ? { data, mimeType: photo.contentType } : null;
        })
      )
    ).filter((image) => image !== null);
    if (images.length === 0) return null;
    const text = await describeRepair({ images, locale, draft });
    return text || null;
  } catch (error) {
    console.error('ProBot repair description failed:', error instanceof Error ? error.message : error);
    return null;
  }
}
