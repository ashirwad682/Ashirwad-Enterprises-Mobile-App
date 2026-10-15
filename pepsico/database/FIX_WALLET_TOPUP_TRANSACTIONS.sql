-- Migration: Fix Wallet Top-Up Constraints and Schema
-- Allows 'topup' as a valid transaction_type and ensures payment_reference column exists

BEGIN;

-- 1. Drop existing constraint on transaction_type if present
ALTER TABLE public.wallet_transactions
  DROP CONSTRAINT IF EXISTS wallet_transactions_transaction_type_check;

-- 2. Re-add constraint with 'topup' included
ALTER TABLE public.wallet_transactions
  ADD CONSTRAINT wallet_transactions_transaction_type_check
  CHECK (transaction_type IN (
    'refund', 'cashback', 'reward', 'manual_credit', 'manual_debit', 
    'purchase', 'adjustment', 'promotional', 'welcome_bonus', 'topup'
  ));

-- 3. Add payment_reference column if missing
ALTER TABLE public.wallet_transactions
  ADD COLUMN IF NOT EXISTS payment_reference TEXT;

-- 4. Unique index on payment_reference to prevent duplicate top-up credits
CREATE UNIQUE INDEX IF NOT EXISTS idx_wallet_tx_payment_ref
  ON public.wallet_transactions (payment_reference)
  WHERE payment_reference IS NOT NULL;

COMMIT;
