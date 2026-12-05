-- Services on the pro's public page and booking are separate from line items for estimates and invoices.
-- Both live in pro_crm_services; show_on_profile marks the ones customers see and can book.
-- Quick-adds from an estimate or invoice start hidden. The Services page and the business page start shown.

ALTER TABLE public.pro_crm_services
  ADD COLUMN IF NOT EXISTS show_on_profile BOOLEAN NOT NULL DEFAULT false;

-- Existing rows: services made for the public page have a photo or a category; estimate quick-adds have neither.
UPDATE public.pro_crm_services AS s
SET show_on_profile = true
WHERE COALESCE(TRIM(s.category), '') <> ''
   OR EXISTS (SELECT 1 FROM public.pro_crm_service_images AS i WHERE i.service_id = s.id);
