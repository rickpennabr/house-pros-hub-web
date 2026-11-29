/**
 * Which chat a message or conversation belongs to.
 *
 * A person has one probot_conversations row. ProBot and every business they talk to share it, and
 * probot_messages.business_id says which chat a message is in (none = ProBot). These helpers are the
 * one place that turns that into "the chat on screen", for the chat page and the chat area.
 */

/** The fields of a message these rules read. */
export interface RoutedMessage {
  id: string;
  sender: 'visitor' | 'admin';
  business_id?: string;
  admin_sent_as?: 'probot' | 'business' | 'hub_agent';
}

/** The fields of a chat contact these rules read. */
export interface RoutedContact {
  id: string;
  isProBot: boolean;
  businessId?: string;
  conversationId?: string;
}

/** The fields of a conversation row (admin or pro history) these rules read. */
export interface RoutedConversation {
  id: string;
  business_id?: string;
  user_id?: string | null;
  participant_type?: 'customer' | 'contractor';
}

/** Dedupe by id so React keys are unique (merged conversations or refetch races). */
export function dedupeMessagesById<T extends { id: string }>(messages: T[]): T[] {
  const seen = new Set<string>();
  return messages.filter((m) => {
    if (seen.has(m.id)) return false;
    seen.add(m.id);
    return true;
  });
}

/**
 * Customer view: ProBot = untagged messages; a business contact = that business's chat.
 * Pro replies saved without business_id (older rows, or a failed insert retry) belong to the business
 * the customer last wrote to. File them there only, never in ProBot too, and show them as that business.
 */
export function filterMessagesForContact<T extends RoutedMessage>(
  messages: T[],
  contact: Pick<RoutedContact, 'isProBot' | 'businessId'>
): T[] {
  let activeBusiness: string | undefined;
  const threadOf = new Map<string, string | undefined>();
  for (const m of messages) {
    const bid = m.business_id ?? undefined;
    if (m.sender === 'visitor') activeBusiness = bid;
    const explicitHub = m.admin_sent_as === 'probot' || m.admin_sent_as === 'hub_agent';
    threadOf.set(m.id, bid ?? (m.sender === 'admin' && !explicitHub ? activeBusiness : undefined));
  }
  if (contact.isProBot) {
    return messages.filter((m) => !threadOf.get(m.id));
  }
  const businessId = contact.businessId;
  if (!businessId) return messages;
  return messages
    .filter((m) => threadOf.get(m.id) === businessId)
    .map((m) => (m.business_id ? m : { ...m, business_id: businessId }));
}

/**
 * The contact a conversation opens as. The person first: a customer's chat with a business is still
 * that customer's chat. A pro writing as a customer has no customer contact (they are listed as their
 * business), so that one falls back to the business.
 */
export function getContactForConversation<C extends RoutedContact>(
  conv: RoutedConversation,
  contacts: C[]
): C | undefined {
  const userId = conv.user_id;
  const person = contacts.find(
    (c) => !c.businessId && (c.conversationId === conv.id || (userId && c.id === `customer-${userId}`))
  );
  if (person) return person;
  return conv.business_id ? contacts.find((c) => c.businessId === conv.business_id) : undefined;
}

/**
 * Admin list: put the conversation id on business contacts for a pro's own thread with that
 * business (participant 'contractor'). A customer's chat with a business opens from the customer's
 * contact, never from the business, and the admin's own chats are left out: clicking that business
 * opens the admin's own chat with it, not the admin "reply to customer" view of themselves.
 */
export function mergeConversationIdsIntoContacts<C extends RoutedContact>(
  contacts: C[],
  conversations: RoutedConversation[],
  ownUserId?: string | null
): C[] {
  return contacts.map((c) => {
    if (!c.businessId) return c;
    const conv = conversations.find(
      (r) => r.business_id === c.businessId && r.participant_type === 'contractor' && !(ownUserId && r.user_id === ownUserId)
    );
    return conv ? { ...c, conversationId: conv.id } : c;
  });
}
