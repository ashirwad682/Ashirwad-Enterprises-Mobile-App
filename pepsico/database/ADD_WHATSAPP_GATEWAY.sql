-- ============================================================================
-- Ashirwad Enterprises - WhatsApp Business Gateway & Audit Trail Schema
-- ============================================================================

-- 1. WhatsApp Gateway Settings Configuration
CREATE TABLE IF NOT EXISTS public.whatsapp_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_account_id TEXT DEFAULT '',
  phone_number_id TEXT DEFAULT '',
  access_token_encrypted TEXT DEFAULT '',
  webhook_verify_token TEXT DEFAULT '',
  status TEXT DEFAULT 'inactive' CHECK (status IN ('active', 'inactive', 'coming_soon', 'error')),
  enabled BOOLEAN DEFAULT false,
  sender_name TEXT DEFAULT 'Ashirwad Enterprises',
  support_phone TEXT DEFAULT '+91 6204938006',
  templates JSONB DEFAULT '{"order_confirmation": "order_confirmed_v1", "dispatch_alert": "order_dispatched_v1", "delivery_update": "order_delivered_v1", "otp": "auth_otp_v1"}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. WhatsApp Notification Audit Trail Log
CREATE TABLE IF NOT EXISTS public.whatsapp_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  order_id TEXT,
  phone_number TEXT NOT NULL,
  message_type TEXT NOT NULL CHECK (message_type IN ('order_confirmation', 'dispatch_alert', 'delivery_update', 'otp', 'payment_confirmation', 'custom', 'test')),
  template_name TEXT,
  provider_message_id TEXT,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'delivered', 'read', 'failed', 'simulated')),
  content TEXT,
  error_message TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  sent_at TIMESTAMPTZ DEFAULT NOW(),
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Indexes for queries & filtering
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_user_id ON public.whatsapp_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_order_id ON public.whatsapp_messages(order_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_status ON public.whatsapp_messages(status);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_created_at ON public.whatsapp_messages(created_at DESC);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.whatsapp_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;

-- 5. Safe dynamic cleanup and recreation of policies
DO $$ 
BEGIN
  -- Drop existing policies if found
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'whatsapp_settings' AND policyname = 'Allow service_role full access to whatsapp_settings') THEN
    DROP POLICY "Allow service_role full access to whatsapp_settings" ON public.whatsapp_settings;
  END IF;
  
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'whatsapp_messages' AND policyname = 'Allow service_role full access to whatsapp_messages') THEN
    DROP POLICY "Allow service_role full access to whatsapp_messages" ON public.whatsapp_messages;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'whatsapp_settings' AND policyname = 'Allow authenticated users to read whatsapp_settings') THEN
    DROP POLICY "Allow authenticated users to read whatsapp_settings" ON public.whatsapp_settings;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'whatsapp_messages' AND policyname = 'Allow users to view own whatsapp_messages') THEN
    DROP POLICY "Allow users to view own whatsapp_messages" ON public.whatsapp_messages;
  END IF;
END $$;

-- 6. Create RLS Policies
CREATE POLICY "Allow service_role full access to whatsapp_settings" ON public.whatsapp_settings
  FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Allow service_role full access to whatsapp_messages" ON public.whatsapp_messages
  FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Allow authenticated users to read whatsapp_settings" ON public.whatsapp_settings
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Allow users to view own whatsapp_messages" ON public.whatsapp_messages
  FOR SELECT USING (auth.uid() = user_id);
