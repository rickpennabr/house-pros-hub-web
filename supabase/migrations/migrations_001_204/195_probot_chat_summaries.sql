-- ProBot chats: one row per chat, computed in the database.
--
-- A person has one probot_conversations row; ProBot and every business they talk to share it, and
-- probot_messages.business_id says which chat a message belongs to (NULL = ProBot). The chat list,
-- unread badges and pro inbox used to download up to 2000 raw messages and count them in the API
-- (and Supabase returns at most 1000 rows, so big inboxes came out wrong). These functions return
-- one summary row per chat instead.
--
-- It also lets signed-in people read their own messages, so Supabase realtime reaches pros and
-- customers (it already reached the admin). Guests keep the slow poll. Safe to run again.

-- 1) Index for "this business's chats, newest first".
CREATE INDEX IF NOT EXISTS idx_probot_messages_business_conv_created
  ON public.probot_messages (business_id, conversation_id, created_at DESC)
  WHERE business_id IS NOT NULL;

-- 2) A business's chats with its customers: one row per conversation.
CREATE OR REPLACE FUNCTION public.probot_business_chats(p_business_id uuid)
RETURNS TABLE (
  conversation_id uuid,
  user_id uuid,
  visitor_id text,
  visitor_display_name text,
  last_at timestamptz,
  last_body text,
  last_sender text,
  last_read_at timestamptz,
  last_attachments jsonb,
  first_visitor_body text,
  first_visitor_at timestamptz,
  unread integer
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH mine AS (
    SELECT m.conversation_id, m.created_at, m.body, m.sender, m.read_at, m.attachments
    FROM public.probot_messages m
    WHERE m.business_id = p_business_id
  ),
  last_msg AS (
    SELECT DISTINCT ON (mine.conversation_id) mine.*
    FROM mine
    ORDER BY mine.conversation_id, mine.created_at DESC
  ),
  first_visitor AS (
    SELECT DISTINCT ON (mine.conversation_id) mine.conversation_id, mine.body, mine.created_at
    FROM mine
    WHERE mine.sender = 'visitor'
    ORDER BY mine.conversation_id, mine.created_at ASC
  ),
  unread AS (
    SELECT mine.conversation_id, count(*)::integer AS n
    FROM mine
    WHERE mine.sender = 'visitor' AND mine.read_at IS NULL
    GROUP BY mine.conversation_id
  )
  SELECT
    c.id,
    c.user_id,
    c.visitor_id,
    c.visitor_display_name,
    l.created_at,
    l.body,
    l.sender,
    l.read_at,
    l.attachments,
    f.body,
    f.created_at,
    COALESCE(u.n, 0)
  FROM last_msg l
  JOIN public.probot_conversations c ON c.id = l.conversation_id
  LEFT JOIN first_visitor f ON f.conversation_id = l.conversation_id
  LEFT JOIN unread u ON u.conversation_id = l.conversation_id
  ORDER BY l.created_at DESC;
$$;

-- 3) A person's own chats: one row per business they talk to (business_id NULL = ProBot).
CREATE OR REPLACE FUNCTION public.probot_personal_chats(p_user_id uuid)
RETURNS TABLE (
  business_id uuid,
  last_at timestamptz,
  last_body text,
  last_sender text,
  last_read_at timestamptz,
  last_attachments jsonb,
  unread integer
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH mine AS (
    SELECT m.business_id, m.created_at, m.body, m.sender, m.read_at, m.attachments
    FROM public.probot_messages m
    JOIN public.probot_conversations c ON c.id = m.conversation_id
    WHERE c.user_id = p_user_id
  ),
  last_msg AS (
    SELECT DISTINCT ON (mine.business_id) mine.*
    FROM mine
    ORDER BY mine.business_id, mine.created_at DESC
  ),
  unread AS (
    SELECT mine.business_id, count(*)::integer AS n
    FROM mine
    WHERE mine.sender = 'admin' AND mine.read_at IS NULL
    GROUP BY mine.business_id
  )
  SELECT l.business_id, l.created_at, l.body, l.sender, l.read_at, l.attachments, COALESCE(u.n, 0)
  FROM last_msg l
  LEFT JOIN unread u ON u.business_id IS NOT DISTINCT FROM l.business_id
  ORDER BY l.created_at DESC;
$$;

-- Only the API (service role) calls these; they take any id, so the browser must not.
REVOKE ALL ON FUNCTION public.probot_business_chats(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.probot_personal_chats(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.probot_business_chats(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.probot_personal_chats(uuid) TO service_role;

-- 4) Realtime for pros and signed-in customers. Supabase realtime only sends a row to a browser
-- that may SELECT it. Writes stay API-only (the "No direct insert update delete" policy).
-- probot_conversations is closed to the browser (API only), so the checks are yes/no helpers
-- that run with the owner's rights and only ever answer for the signed-in user.
CREATE OR REPLACE FUNCTION public.probot_owns_conversation(p_conversation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.probot_conversations c
    WHERE c.id = p_conversation_id AND c.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.probot_owns_business(p_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = p_business_id AND b.owner_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.probot_owns_conversation(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.probot_owns_business(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.probot_owns_conversation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.probot_owns_business(uuid) TO authenticated;

-- A pro reads the messages of their own business's chats (never the customer's ProBot chat or
-- other pros' messages, which carry another business_id or none).
DROP POLICY IF EXISTS "Pros read their business chat messages" ON public.probot_messages;
CREATE POLICY "Pros read their business chat messages"
  ON public.probot_messages FOR SELECT
  TO authenticated
  USING (business_id IS NOT NULL AND public.probot_owns_business(business_id));

-- A signed-in person reads the messages in their own conversation (all their own chats).
DROP POLICY IF EXISTS "People read their own chat messages" ON public.probot_messages;
CREATE POLICY "People read their own chat messages"
  ON public.probot_messages FOR SELECT
  TO authenticated
  USING (public.probot_owns_conversation(conversation_id));

ANALYZE public.probot_messages;
