-- ============================================================
-- PAYMENT REFUNDS TABLE
-- Stores auto-refunds for payments where order creation failed
-- (e.g. INSUFFICIENT_STOCK after Razorpay captured payment)
-- ============================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.payment_refunds (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID REFERENCES public.users(id) ON DELETE SET NULL,
  razorpay_payment_id   TEXT NOT NULL UNIQUE,
  razorpay_order_id     TEXT,
  razorpay_refund_id    TEXT,
  amount                NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  reason                TEXT NOT NULL DEFAULT 'INSUFFICIENT_STOCK',
  failure_details       JSONB DEFAULT '{}',
  refund_status         TEXT NOT NULL DEFAULT 'initiated'
                          CHECK (refund_status IN ('initiated', 'processed', 'failed')),
  customer_name         TEXT,
  customer_email        TEXT,
  created_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at            TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_payment_refunds_user     ON public.payment_refunds(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_refunds_payment  ON public.payment_refunds(razorpay_payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_refunds_status   ON public.payment_refunds(refund_status);

-- RLS
ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access payment_refunds" ON public.payment_refunds;
CREATE POLICY "Service role full access payment_refunds" ON public.payment_refunds
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMIT;
