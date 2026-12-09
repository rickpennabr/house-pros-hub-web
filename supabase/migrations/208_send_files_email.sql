-- Send files by email (CRM > Client portal > Send files): an HOA drawing, plans, a permit, photos.
-- The email is tracked like estimates and invoices (delivered, bounced), goes on the client's
-- timeline, and the pro can keep message templates. The app keeps working without this migration:
-- sending still works, only tracking, the timeline line and saved templates are skipped.

-- Delivery tracking: a "files" email.
ALTER TABLE public.pro_crm_email_deliveries DROP CONSTRAINT IF EXISTS pro_crm_email_deliveries_kind_check;
ALTER TABLE public.pro_crm_email_deliveries
  ADD CONSTRAINT pro_crm_email_deliveries_kind_check
  CHECK (kind IN ('estimate', 'invoice', 'reminder', 'statement', 'files'));

-- Timeline: "Files emailed".
ALTER TABLE public.pro_crm_activity DROP CONSTRAINT IF EXISTS pro_crm_activity_kind_check;
ALTER TABLE public.pro_crm_activity
  ADD CONSTRAINT pro_crm_activity_kind_check
  CHECK (kind IN ('estimate_sent', 'estimate_viewed', 'invoice_viewed', 'statement_sent', 'email_delivered', 'email_bounced', 'email_complained', 'files_sent'));

-- The pro's own message templates (the Hub also offers built-in ones in code).
CREATE TABLE IF NOT EXISTS public.pro_crm_email_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  subject TEXT NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 200),
  body TEXT NOT NULL CHECK (char_length(body) <= 5000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pro_crm_email_templates_owner ON public.pro_crm_email_templates (owner_id, name);

ALTER TABLE public.pro_crm_email_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pro_crm_email_templates_owner_all ON public.pro_crm_email_templates;
CREATE POLICY pro_crm_email_templates_owner_all ON public.pro_crm_email_templates
  FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

COMMENT ON TABLE public.pro_crm_email_templates IS
  'Message templates a pro saves for emailing files to clients (Send files). Placeholders: {client}, {first_name}, {address}, {project}, {business}.';
