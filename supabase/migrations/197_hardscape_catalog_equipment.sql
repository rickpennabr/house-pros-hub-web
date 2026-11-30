-- Hardscape ProQuote: equipment (dumpster, bobcat, stump grinder…) joins services and materials
-- in each pro's price list. Equipment is billed on its own estimate lines, per day/load/each.

ALTER TABLE public.pro_crm_hardscape_catalog
  DROP CONSTRAINT IF EXISTS pro_crm_hardscape_catalog_kind_check;

ALTER TABLE public.pro_crm_hardscape_catalog
  ADD CONSTRAINT pro_crm_hardscape_catalog_kind_check
  CHECK (kind IN ('service', 'material', 'equipment'));

COMMENT ON TABLE public.pro_crm_hardscape_catalog IS
  'Hardscape ProQuote price list per pro: services and materials priced per unit (sq ft by default), and equipment priced per day, load or each.';
