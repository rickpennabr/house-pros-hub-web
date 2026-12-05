-- Booking rules a pro sets in ProsCRM > Calendar > Hours, a visit length per service, and no-shows.
-- Each businesses column is read on its own by the app, so a database without this migration still
-- books (with the defaults below).

-- Minimum notice: the earliest a customer can book, in minutes from now (default 2 hours, the same
-- lead time that locks changing an appointment).
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS booking_min_notice_minutes INTEGER NOT NULL DEFAULT 120
    CHECK (booking_min_notice_minutes BETWEEN 0 AND 10080);

-- How far ahead customers can book, in days (default 60).
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS booking_max_days_ahead INTEGER NOT NULL DEFAULT 60
    CHECK (booking_max_days_ahead BETWEEN 1 AND 365);

-- Upcoming appointments one customer may hold with this business at once (default 2).
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS booking_max_open_per_customer INTEGER NOT NULL DEFAULT 2
    CHECK (booking_max_open_per_customer BETWEEN 1 AND 10);

-- How long a visit for this service takes. Null: one appointment slot. A visit for several services
-- takes their lengths added up, rounded up to whole slots.
ALTER TABLE public.pro_crm_services
  ADD COLUMN IF NOT EXISTS booking_minutes INTEGER
    CHECK (booking_minutes IS NULL OR booking_minutes BETWEEN 15 AND 480);

-- The pro can mark that the customer did not show up.
ALTER TABLE public.pro_estimate_bookings
  DROP CONSTRAINT IF EXISTS pro_estimate_bookings_status_check;
ALTER TABLE public.pro_estimate_bookings
  ADD CONSTRAINT pro_estimate_bookings_status_check
    CHECK (status IN ('confirmed', 'cancelled', 'completed', 'no_show'));
