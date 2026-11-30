-- Quick FIX repairs sent to the Hub show on the customer's My Places timeline ("Repair requested").
ALTER TABLE public.customer_place_events
  DROP CONSTRAINT IF EXISTS customer_place_events_kind_check;
ALTER TABLE public.customer_place_events
  ADD CONSTRAINT customer_place_events_kind_check
  CHECK (kind IN (
    'place_entered', 'pro_linked',
    'estimate_received', 'estimate_approved', 'estimate_declined',
    'invoice_received', 'invoice_paid', 'invoice_reminder', 'payment_received',
    'document_received',
    'project_shared', 'project_completed',
    'maintenance_started', 'maintenance_stopped', 'visit_completed',
    'appointment_booked', 'appointment_cancelled', 'appointment_completed', 'appointment_rescheduled',
    'place_updated',
    'repair_requested'
  ));
