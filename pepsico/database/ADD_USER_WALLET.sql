-- ============================================================
-- USER WALLET AND WALLET TRANSACTIONS DATABASE SCHEMA
-- ============================================================

BEGIN;

-- 1) Create Wallets Table
CREATE TABLE IF NOT EXISTS public.wallets (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  balance NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (balance >= 0),
  total_cashback NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (total_cashback >= 0),
  total_refunds NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (total_refunds >= 0),
  total_spent NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (total_spent >= 0),
  pending_credits NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (pending_credits >= 0),
  last_transaction_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2) Create Wallet Transactions Table
CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('refund', 'cashback', 'reward', 'manual_credit', 'manual_debit', 'purchase', 'adjustment', 'promotional', 'welcome_bonus')),
  type TEXT NOT NULL CHECK (type IN ('credit', 'debit')),
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  closing_balance NUMERIC(10,2) NOT NULL CHECK (closing_balance >= 0),
  reason TEXT NOT NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('initiated', 'completed', 'failed', 'pending')),
  initiated_by TEXT NOT NULL DEFAULT 'system' CHECK (initiated_by IN ('admin', 'system')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3) Alter Orders Table to support wallet payments
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS wallet_amount_used NUMERIC(10,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS remaining_payable_amount NUMERIC(10,2) DEFAULT 0.00;

-- 4) Alter Refunds Table to support wallet destination and initiator logging
ALTER TABLE public.refunds
  ADD COLUMN IF NOT EXISTS destination TEXT DEFAULT 'bank' CHECK (destination IN ('bank', 'wallet')),
  ADD COLUMN IF NOT EXISTS initiated_by TEXT DEFAULT 'Admin';

-- 5) Indexes for wallets and transactions
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_user ON public.wallet_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_order ON public.wallet_transactions(order_id);

-- 6) Enable RLS
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;

-- 7) RLS Policies
DROP POLICY IF EXISTS "Users can view their own wallet" ON public.wallets;
CREATE POLICY "Users can view their own wallet" ON public.wallets
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admin full access wallets" ON public.wallets;
CREATE POLICY "Admin full access wallets" ON public.wallets
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Users can view their own transactions" ON public.wallet_transactions;
CREATE POLICY "Users can view their own transactions" ON public.wallet_transactions
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admin full access transactions" ON public.wallet_transactions;
CREATE POLICY "Admin full access transactions" ON public.wallet_transactions
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 8) Seed Welcome Bonus for existing users (₹100)
-- Create wallet for users who don't have one
INSERT INTO public.wallets (user_id, balance, total_cashback, total_refunds, total_spent, pending_credits, last_transaction_date, created_at, updated_at)
SELECT id, 100.00, 0.00, 0.00, 0.00, 0.00, NOW(), NOW(), NOW() FROM public.users
ON CONFLICT (user_id) DO NOTHING;

-- Log the transaction
INSERT INTO public.wallet_transactions (user_id, transaction_type, type, amount, closing_balance, reason, status, initiated_by, created_at)
SELECT id, 'reward', 'credit', 100.00, 100.00, 'Welcome Bonus!', 'completed', 'system', NOW() FROM public.users
WHERE id NOT IN (
  SELECT user_id FROM public.wallet_transactions WHERE reason = 'Welcome Bonus!'
);

COMMIT;

NOTIFY pgrst, 'reload schema';
