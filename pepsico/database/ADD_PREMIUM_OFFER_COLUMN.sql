-- Alter table offers to add columns for premium offers
ALTER TABLE public.offers ADD COLUMN IF NOT EXISTS is_premium_only BOOLEAN DEFAULT FALSE;
