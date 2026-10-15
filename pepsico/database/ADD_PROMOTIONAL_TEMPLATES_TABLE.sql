-- ==============================================================================
-- Migration: Add Promotional Templates and Audit Logs Tables
-- ==============================================================================

-- 1. Promotional Templates Table
CREATE TABLE IF NOT EXISTS public.promotional_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL,
    description TEXT DEFAULT '',
    html_content TEXT NOT NULL,
    css_content TEXT DEFAULT '',
    javascript_content TEXT DEFAULT '',
    status VARCHAR(50) NOT NULL DEFAULT 'DRAFT', -- DRAFT, PUBLISHED, UNPUBLISHED, EXPIRED, ARCHIVED
    published BOOLEAN DEFAULT FALSE,
    created_by VARCHAR(100) DEFAULT 'admin',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    published_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    version INTEGER DEFAULT 1,
    parent_template_id UUID REFERENCES public.promotional_templates(id) ON DELETE SET NULL
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_promotional_templates_slug ON public.promotional_templates(slug);
CREATE INDEX IF NOT EXISTS idx_promotional_templates_status ON public.promotional_templates(status);
CREATE INDEX IF NOT EXISTS idx_promotional_templates_expires_at ON public.promotional_templates(expires_at);

-- 2. Promotional Audit Logs Table
CREATE TABLE IF NOT EXISTS public.promotional_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id VARCHAR(100) DEFAULT 'admin',
    promotion_id UUID,
    action VARCHAR(100) NOT NULL, -- CREATED, UPDATED, PREVIEWED, PUBLISHED, UNPUBLISHED, DUPLICATED, ARCHIVED, COPIED_LINK
    details JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_promotional_audit_logs_promotion_id ON public.promotional_audit_logs(promotion_id);
CREATE INDEX IF NOT EXISTS idx_promotional_audit_logs_created_at ON public.promotional_audit_logs(created_at);

-- Enable RLS
ALTER TABLE public.promotional_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotional_audit_logs ENABLE ROW LEVEL SECURITY;

-- Policies for promotional_templates
CREATE POLICY "Allow public read access to published promotional_templates"
    ON public.promotional_templates
    FOR SELECT
    USING (status = 'PUBLISHED' AND (expires_at IS NULL OR expires_at > NOW()));

CREATE POLICY "Allow service role full access to promotional_templates"
    ON public.promotional_templates
    FOR ALL
    USING (true)
    WITH CHECK (true);

-- Policies for promotional_audit_logs
CREATE POLICY "Allow service role full access to promotional_audit_logs"
    ON public.promotional_audit_logs
    FOR ALL
    USING (true)
    WITH CHECK (true);
