-- Where an estimate was made: NULL for the regular Estimate form, 'proquote_hardscape' for the
-- Hardscape ProQuote. The ProQuote page lists its own estimates with it (ProQuotes tab).

ALTER TABLE public.pro_crm_estimates
  ADD COLUMN IF NOT EXISTS source TEXT
  CHECK (source IS NULL OR source IN ('proquote_hardscape', 'proquote_landscape'));

CREATE INDEX IF NOT EXISTS pro_crm_estimates_owner_source_idx
  ON public.pro_crm_estimates (owner_id, source)
  WHERE source IS NOT NULL;

COMMENT ON COLUMN public.pro_crm_estimates.source IS
  'Where the estimate was made: NULL = Estimate form, proquote_hardscape / proquote_landscape = that ProQuote.';
