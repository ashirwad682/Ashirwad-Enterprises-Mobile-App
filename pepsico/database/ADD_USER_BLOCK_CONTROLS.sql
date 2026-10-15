-- ─────────────────────────────────────────────────────────────────────────
-- ADD USER BLOCK CONTROLS
-- Adds three flag columns to the users table:
--   is_blocked                → prevents order placement + sends notification
--   offers_blocked            → hides & disables auto-apply of offers
--   documents_not_submitted   → soft flag for missing KYC docs (blocks ordering)
-- ─────────────────────────────────────────────────────────────────────────

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN DEFAULT false;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS offers_blocked BOOLEAN DEFAULT false;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS documents_not_submitted BOOLEAN DEFAULT false;
