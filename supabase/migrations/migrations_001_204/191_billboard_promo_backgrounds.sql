-- Pro Billboard promotions: up to 5 photos behind the offer (they take turns), or one video.
-- media_url stays the first background (photo or video); extra_media_urls holds photos 2 to 5.

ALTER TABLE public.pro_billboard_slides
  ADD COLUMN IF NOT EXISTS extra_media_urls TEXT[];

ALTER TABLE public.pro_billboard_slides
  DROP CONSTRAINT IF EXISTS pro_billboard_slides_extra_media_shape;

ALTER TABLE public.pro_billboard_slides
  ADD CONSTRAINT pro_billboard_slides_extra_media_shape CHECK (
    extra_media_urls IS NULL
    OR (
      kind = 'promotion'
      AND media_url IS NOT NULL
      AND cardinality(extra_media_urls) BETWEEN 1 AND 4
    )
  );

COMMENT ON COLUMN public.pro_billboard_slides.extra_media_urls IS
  'Promotion photos 2 to 5 behind the offer (media_url is the first). NULL with a video or a single photo.';
