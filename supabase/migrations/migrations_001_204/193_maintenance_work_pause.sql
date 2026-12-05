-- Maintenance visits: "Work pause" next to "Take a break". A work pause stops the visit clock like a
-- break (waiting on the customer, a supply run, weather) but is saved apart from breaks, with why.
--
-- - status 'paused' while a work pause is open (pause_started_at holds when it began, as for a break)
-- - pause_reason: why the open pause started; work_pause_seconds: closed work pauses on the visit
-- - visit_breaks rows get kind ('break' or 'pause') and reason, so each pause keeps its why
-- - days get total_work_pause_seconds

ALTER TABLE public.pro_crm_maintenance_visits
  DROP CONSTRAINT IF EXISTS pro_crm_maintenance_visits_status_check;

ALTER TABLE public.pro_crm_maintenance_visits
  ADD CONSTRAINT pro_crm_maintenance_visits_status_check
  CHECK (status IN ('in_progress', 'on_break', 'paused', 'completed', 'cancelled'));

ALTER TABLE public.pro_crm_maintenance_visits
  ADD COLUMN IF NOT EXISTS work_pause_seconds INTEGER NOT NULL DEFAULT 0 CHECK (work_pause_seconds >= 0),
  ADD COLUMN IF NOT EXISTS pause_reason TEXT CHECK (pause_reason IS NULL OR char_length(pause_reason) <= 200);

COMMENT ON COLUMN public.pro_crm_maintenance_visits.work_pause_seconds IS
  'Total work pause seconds (not breaks): the clock was stopped for a reason such as waiting on the customer.';
COMMENT ON COLUMN public.pro_crm_maintenance_visits.pause_reason IS
  'Why the open work pause started. Cleared on resume; each pause keeps its reason in visit_breaks.';

ALTER TABLE public.pro_crm_maintenance_visit_breaks
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'break' CHECK (kind IN ('break', 'pause')),
  ADD COLUMN IF NOT EXISTS reason TEXT CHECK (reason IS NULL OR char_length(reason) <= 200);

ALTER TABLE public.pro_crm_maintenance_days
  ADD COLUMN IF NOT EXISTS total_work_pause_seconds INTEGER NOT NULL DEFAULT 0 CHECK (total_work_pause_seconds >= 0);
