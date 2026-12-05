-- Did the customer get the email? Each estimate, invoice, payment reminder and statement email keeps
-- the id Resend gave it; Resend's delivery webhook (/api/webhooks/email) then marks it delivered,
-- delayed, bounced (wrong or full address) or complained (marked as spam). Written by the server.

CREATE TABLE IF NOT EXISTS public.pro_crm_email_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  resend_email_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('estimate', 'invoice', 'reminder', 'statement')),
  customer_id UUID REFERENCES public.pro_crm_customers(id) ON DELETE SET NULL,
  estimate_id UUID REFERENCES public.pro_crm_estimates(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES public.pro_crm_invoices(id) ON DELETE CASCADE,
  to_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'delivered', 'delayed', 'bounced', 'complained')),
  detail TEXT,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pro_crm_email_deliveries_owner ON public.pro_crm_email_deliveries (owner_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS pro_crm_email_deliveries_estimate ON public.pro_crm_email_deliveries (estimate_id) WHERE estimate_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS pro_crm_email_deliveries_invoice ON public.pro_crm_email_deliveries (invoice_id) WHERE invoice_id IS NOT NULL;

ALTER TABLE public.pro_crm_email_deliveries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pro_crm_email_deliveries_owner_read ON public.pro_crm_email_deliveries;
CREATE POLICY pro_crm_email_deliveries_owner_read ON public.pro_crm_email_deliveries
  FOR SELECT USING (auth.uid() = owner_id);

-- Delivery news on the customer's timeline, the activity bell and ProBot.
ALTER TABLE public.pro_crm_activity DROP CONSTRAINT IF EXISTS pro_crm_activity_kind_check;
ALTER TABLE public.pro_crm_activity
  ADD CONSTRAINT pro_crm_activity_kind_check
  CHECK (kind IN ('estimate_sent', 'estimate_viewed', 'invoice_viewed', 'statement_sent', 'email_delivered', 'email_bounced', 'email_complained'));

COMMENT ON TABLE public.pro_crm_email_deliveries IS
  'Customer emails (estimate, invoice, reminder, statement) and what Resend reported: delivered, delayed, bounced, complained.';
