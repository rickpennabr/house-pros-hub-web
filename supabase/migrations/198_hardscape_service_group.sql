-- Hardscape ProQuote: services show in two groups, base preparation then installation.
-- A service the pro adds from a group stays in that group. Empty means "group it by its name".

ALTER TABLE public.pro_crm_hardscape_catalog
  ADD COLUMN IF NOT EXISTS service_group TEXT
  CHECK (service_group IS NULL OR service_group IN ('prep', 'install'));

COMMENT ON COLUMN public.pro_crm_hardscape_catalog.service_group IS
  'ProQuote services group: prep (base preparation) or install (installation). NULL groups the service by its name.';
