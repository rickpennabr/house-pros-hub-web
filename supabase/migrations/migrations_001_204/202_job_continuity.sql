-- Job continuity: what comes after an approval or a payment.
-- * ProBot cards "Deposit paid: set the start date" (invoice) and "Job done: final invoice, review,
--   maintenance plan" (project).
-- * The customer's "Your job starts ..." reminder is sent once per project.
-- * A review request is sent at most once in a while per customer (pro's tap or after the job is paid).

ALTER TABLE public.probot_followups DROP CONSTRAINT IF EXISTS probot_followups_kind_check;
ALTER TABLE public.probot_followups
  ADD CONSTRAINT probot_followups_kind_check
  CHECK (kind IN ('invoice_unpaid', 'estimate_waiting', 'estimate_accepted', 'project_finishing', 'project_starting', 'deposit_paid', 'project_completed'));

ALTER TABLE public.pro_crm_projects ADD COLUMN IF NOT EXISTS start_notice_sent_at TIMESTAMPTZ;
ALTER TABLE public.pro_crm_customers ADD COLUMN IF NOT EXISTS review_requested_at TIMESTAMPTZ;
