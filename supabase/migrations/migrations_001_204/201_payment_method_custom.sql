-- Payments: Zelle joins the usual methods, and a pro can type their own (Venmo, Cash App…).
-- The method is now any short text instead of a fixed list.

DO $$
DECLARE
  item RECORD;
BEGIN
  FOR item IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'pro_crm_invoice_payments'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%method%'
  LOOP
    EXECUTE format('ALTER TABLE public.pro_crm_invoice_payments DROP CONSTRAINT %I', item.conname);
  END LOOP;
END $$;

ALTER TABLE public.pro_crm_invoice_payments
  ADD CONSTRAINT pro_crm_invoice_payments_method_check
  CHECK (char_length(btrim(method)) BETWEEN 1 AND 30);

COMMENT ON COLUMN public.pro_crm_invoice_payments.method IS
  'How the customer paid: cash, check, card, zelle, transfer, other, or the pro''s own (up to 30 characters).';
