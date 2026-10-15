-- Migration: Add wallet top-up support
-- Adds payment_reference column and topup transaction type to wallet_transactions

-- Add payment_reference column for idempotency checks
ALTER TABLE wallet_transactions
  ADD COLUMN IF NOT EXISTS payment_reference TEXT;

-- Create unique index to prevent duplicate credits for same payment
CREATE UNIQUE INDEX IF NOT EXISTS idx_wallet_tx_payment_ref
  ON wallet_transactions (payment_reference)
  WHERE payment_reference IS NOT NULL;

-- Confirm
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'wallet_transactions'
  AND column_name = 'payment_reference';
