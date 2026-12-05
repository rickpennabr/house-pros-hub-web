-- Pro Billboard price board: a promotion can carry 1 to 4 price cards
-- (for example Small / Medium / Large, "Starts at", "$60"). NULL keeps the classic promotion look.

ALTER TABLE public.pro_billboard_slides
  ADD COLUMN IF NOT EXISTS price_tiers JSONB;

ALTER TABLE public.pro_billboard_slides
  DROP CONSTRAINT IF EXISTS pro_billboard_slides_price_tiers_shape;

ALTER TABLE public.pro_billboard_slides
  ADD CONSTRAINT pro_billboard_slides_price_tiers_shape CHECK (
    price_tiers IS NULL
    OR (
      kind = 'promotion'
      AND jsonb_typeof(price_tiers) = 'array'
      AND jsonb_array_length(price_tiers) BETWEEN 1 AND 4
    )
  );

COMMENT ON COLUMN public.pro_billboard_slides.price_tiers IS
  'Price board cards for a promotion: [{ "label", "note", "price" }], 1 to 4. NULL = classic promotion.';
