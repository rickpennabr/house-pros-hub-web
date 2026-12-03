-- ProBot answers the phone (Twilio). Caller ID only says who is probably calling; a 6-digit Phone PIN
-- typed on the keypad proves it. Both tables are written by the server only (service role).

-- A pro's phone access: the PIN (scrypt hash, never the PIN itself) and the lockout after wrong tries.
CREATE TABLE IF NOT EXISTS public.probot_phone_access (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT true,
  pin_hash TEXT NOT NULL,
  pin_salt TEXT NOT NULL,
  -- Wrong PINs in a row (reset by a right one). 3 locks phone access for 30 minutes.
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  -- Failed checks today (server day): 5 turn phone access off until the pro turns it back on.
  failed_day DATE,
  failed_today INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.probot_phone_access ENABLE ROW LEVEL SECURITY;
-- No client policies: the PIN hash never leaves the server. The settings API answers "set / not set".

-- One row per call (Twilio CallSid). The verification lives here, never in the webhook URL.
CREATE TABLE IF NOT EXISTS public.probot_calls (
  call_sid TEXT PRIMARY KEY,
  from_digits TEXT,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  -- Twilio StirVerstat (caller ID attestation), e.g. TN-Validation-Passed-A.
  stir TEXT,
  status TEXT NOT NULL DEFAULT 'ringing'
    CHECK (status IN ('ringing', 'choosing', 'verifying', 'verified', 'failed', 'transferred', 'ended', 'abandoned')),
  locale TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'es', 'pt')),
  pin_attempts INT NOT NULL DEFAULT 0,
  verified_at TIMESTAMPTZ,
  -- Accounts on the caller's number when there are several (menu order), before one is picked.
  choices JSONB,
  -- The conversation, in order: [{ sender: 'visitor' | 'admin', body }].
  transcript JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- The ProBot answer being prepared: { turn, status: 'working' | 'ready', text }.
  pending JSONB,
  silent_turns INT NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS probot_calls_user ON public.probot_calls (user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS probot_calls_from ON public.probot_calls (from_digits, started_at DESC);

ALTER TABLE public.probot_calls ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS probot_calls_owner_read ON public.probot_calls;
CREATE POLICY probot_calls_owner_read ON public.probot_calls
  FOR SELECT USING (auth.uid() = user_id);

COMMENT ON TABLE public.probot_phone_access IS 'ProBot phone calls: the pro''s Phone PIN (scrypt hash) and lockout.';
COMMENT ON TABLE public.probot_calls IS 'ProBot phone calls (Twilio): who called, whether they passed the PIN, and the conversation.';
