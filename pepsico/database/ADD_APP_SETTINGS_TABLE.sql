-- ==============================================================================
-- Migration: Add App Settings Table for Dynamic Branding & Admin Profile Config
-- ==============================================================================

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    description TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    updated_by TEXT DEFAULT 'admin'
);

-- Enable RLS
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

-- Allow public read access to settings
CREATE POLICY "Allow public read access to app_settings"
    ON app_settings
    FOR SELECT
    USING (true);

-- Allow service role / admin full access
CREATE POLICY "Allow service role full access to app_settings"
    ON app_settings
    FOR ALL
    USING (true)
    WITH CHECK (true);

-- Seed default settings
INSERT INTO app_settings (key, value, description)
VALUES 
    (
        'distributor_title', 
        '"PepsiCo Distributor"'::jsonb, 
        'Global display term for distributor brand across the entire platform'
    ),
    (
        'admin_profile', 
        '{
            "distributor_title": "PepsiCo Distributor",
            "admin_name": "Ashirwad Enterprises Admin",
            "company_name": "Ashirwad Enterprises",
            "tagline": "Authorized PepsiCo Distributor",
            "email": "ashirwadenterprisesbihar@gmail.com",
            "phone": "+91 6204938006",
            "address": "Patna, Bihar, India",
            "gstin": "10ABCDE1234F1Z5",
            "operating_territory": "Bihar & Eastern Region",
            "support_hours": "08:00 AM - 08:00 PM IST",
            "updated_at": "2026-08-28T00:00:00.000Z"
        }'::jsonb, 
        'Super admin profile details and contact information'
    )
ON CONFLICT (key) DO NOTHING;
