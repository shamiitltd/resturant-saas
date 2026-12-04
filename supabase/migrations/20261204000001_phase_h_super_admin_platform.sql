-- ==============================================================================
-- Phase H: Super Admin Platform Console & SaaS Subscriptions
-- Requirements: FR-TEN-03, FR-SA-01, FR-SA-02, FR-SA-06
-- ==============================================================================

-- 1. Subscription Plans & Feature Entitlements
CREATE TABLE IF NOT EXISTS subscription_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(64) NOT NULL,
    description TEXT,
    price_monthly_minor INT NOT NULL DEFAULT 0 CHECK (price_monthly_minor >= 0),
    price_yearly_minor INT NOT NULL DEFAULT 0 CHECK (price_yearly_minor >= 0),
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    max_outlets INT,          -- NULL = unlimited
    max_staff_users INT,      -- NULL = unlimited
    max_menu_items INT,       -- NULL = unlimited
    entitlements JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Tenant Subscriptions
CREATE TABLE IF NOT EXISTS tenant_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED')),
    billing_cycle VARCHAR(16) NOT NULL DEFAULT 'MONTHLY'
        CHECK (billing_cycle IN ('MONTHLY', 'YEARLY', 'CUSTOM')),
    current_period_start TIMESTAMPTZ NOT NULL DEFAULT now(),
    current_period_end TIMESTAMPTZ,
    trial_ends_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_tenant_active_subscription UNIQUE (tenant_id)
);

CREATE INDEX IF NOT EXISTS idx_tenant_subscriptions_plan ON tenant_subscriptions(plan_id, status);

-- 3. Seed Default Platform Plans (Idempotent)
INSERT INTO subscription_plans (
    code, name, description, price_monthly_minor, price_yearly_minor,
    max_outlets, max_staff_users, max_menu_items, entitlements, sort_order
) VALUES
    (
        'FREE',
        'Free',
        'Essential QR ordering and table billing for single-outlet restaurants.',
        0, 0,
        1, 5, 100,
        '{"qrOrdering": true, "kds": true, "billing": true, "offers": false, "advancedAnalytics": false, "marketplace": false, "apiAccess": false}'::jsonb,
        1
    ),
    (
        'STARTER',
        'Starter',
        'For growing restaurants with up to 3 outlets and promotional campaigns.',
        199900, 1919000,
        3, 20, 500,
        '{"qrOrdering": true, "kds": true, "billing": true, "offers": true, "advancedAnalytics": true, "marketplace": false, "apiAccess": false}'::jsonb,
        2
    ),
    (
        'PRO',
        'Pro',
        'Full multi-outlet operations, analytics, offers, and marketplace connectors.',
        399900, 3839000,
        10, 50, 2000,
        '{"qrOrdering": true, "kds": true, "billing": true, "offers": true, "advancedAnalytics": true, "marketplace": true, "apiAccess": true}'::jsonb,
        3
    ),
    (
        'ENTERPRISE',
        'Enterprise',
        'Unlimited outlets, custom SLA, and dedicated platform support.',
        999900, 9599000,
        NULL, NULL, NULL,
        '{"qrOrdering": true, "kds": true, "billing": true, "offers": true, "advancedAnalytics": true, "marketplace": true, "apiAccess": true}'::jsonb,
        4
    )
ON CONFLICT (code) DO NOTHING;

-- 4. Row-Level Security
ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "platform_plans_select" ON subscription_plans;
CREATE POLICY "platform_plans_select" ON subscription_plans
    FOR SELECT USING (is_active = true OR is_platform_admin());

DROP POLICY IF EXISTS "platform_plans_admin_modify" ON subscription_plans;
CREATE POLICY "platform_plans_admin_modify" ON subscription_plans
    FOR ALL USING (is_platform_admin())
    WITH CHECK (is_platform_admin());

DROP POLICY IF EXISTS "tenant_subscriptions_select" ON tenant_subscriptions;
CREATE POLICY "tenant_subscriptions_select" ON tenant_subscriptions
    FOR SELECT USING (is_platform_admin() OR is_member_of_tenant(tenant_id));

DROP POLICY IF EXISTS "tenant_subscriptions_admin_modify" ON tenant_subscriptions;
CREATE POLICY "tenant_subscriptions_admin_modify" ON tenant_subscriptions
    FOR ALL USING (is_platform_admin())
    WITH CHECK (is_platform_admin());
