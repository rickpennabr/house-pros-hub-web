-- Estimate project costs (from ProQuote): what the pro pays for the job — materials, delivery and
-- equipment. Only the pro sees them; the customer's estimate shows the services, priced to cover them.
-- Kept apart from the materials list (178), which becomes the project's planned materials. Safe to run again.

CREATE TABLE IF NOT EXISTS public.pro_crm_estimate_costs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  estimate_id UUID NOT NULL REFERENCES public.pro_crm_estimates(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'material' CHECK (kind IN ('material', 'delivery', 'equipment')),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 200),
  detail TEXT CHECK (detail IS NULL OR char_length(detail) <= 300),
  area TEXT CHECK (area IS NULL OR char_length(area) <= 120),
  unit TEXT NOT NULL DEFAULT 'each' CHECK (char_length(unit) BETWEEN 1 AND 40),
  qty NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (qty >= 0),
  unit_cost_cents INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_cents >= 0),
  amount_cents INTEGER NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pro_crm_estimate_costs_estimate
  ON public.pro_crm_estimate_costs (estimate_id, sort_order);

ALTER TABLE public.pro_crm_estimate_costs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Owners manage estimate costs" ON public.pro_crm_estimate_costs;
CREATE POLICY "Owners manage estimate costs"
  ON public.pro_crm_estimate_costs FOR ALL TO authenticated
  USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
