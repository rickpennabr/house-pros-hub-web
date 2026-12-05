-- One pro, one appointment at a time: the database refuses two confirmed bookings of the same
-- business whose times overlap.
--
-- The booking API checks that a time is still open and then saves it. Two customers pressing
-- Confirm for the same time in the same instant could both pass that check; with this rule the
-- second save fails (error 23P01), and the API answers "This time was just booked".
-- Cancelled and completed bookings do not count. The travel-time buffer stays a soft rule in the
-- app (lib/booking/openSlots.ts): only the appointment times themselves are blocked here.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Overlapping confirmed bookings already saved would stop the rule from being added. Stop here
-- and name them, so they can be cancelled or moved first.
DO $$
DECLARE
  clash TEXT;
BEGIN
  SELECT string_agg(format('%s and %s (business %s)', a.id, b.id, a.business_id), E'\n')
    INTO clash
  FROM public.pro_estimate_bookings a
  JOIN public.pro_estimate_bookings b
    ON a.business_id = b.business_id
   AND a.id < b.id
   AND a.status = 'confirmed'
   AND b.status = 'confirmed'
   AND tstzrange(a.slot_start_at, a.slot_end_at, '[)') && tstzrange(b.slot_start_at, b.slot_end_at, '[)');
  IF clash IS NOT NULL THEN
    RAISE EXCEPTION E'Confirmed bookings overlap; cancel or move one of each pair, then run this again:\n%', clash;
  END IF;
END $$;

ALTER TABLE public.pro_estimate_bookings
  DROP CONSTRAINT IF EXISTS pro_estimate_bookings_no_overlap;

ALTER TABLE public.pro_estimate_bookings
  ADD CONSTRAINT pro_estimate_bookings_no_overlap
  EXCLUDE USING gist (
    business_id WITH =,
    tstzrange(slot_start_at, slot_end_at, '[)') WITH &&
  )
  WHERE (status = 'confirmed');
