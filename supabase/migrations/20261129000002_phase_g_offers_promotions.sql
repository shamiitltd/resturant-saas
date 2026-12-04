-- ==============================================================================
-- Phase G: Owner Offers, Coupons & Promotions (FR-OWN-03, FR-OWN-04)
-- ==============================================================================

-- 1. Offers & Promotions Table
CREATE TABLE IF NOT EXISTS offers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    location_id UUID REFERENCES locations(id) ON DELETE CASCADE, -- NULL = valid across all branches
    name VARCHAR(100) NOT NULL,
    description TEXT,
    code VARCHAR(40),
    offer_type VARCHAR(32) NOT NULL CHECK (offer_type IN ('PERCENTAGE', 'FLAT')),
    discount_value INT NOT NULL CHECK (discount_value > 0),
    max_discount_minor INT CHECK (max_discount_minor IS NULL OR max_discount_minor >= 0),
    min_order_minor INT NOT NULL DEFAULT 0 CHECK (min_order_minor >= 0),
    usage_limit INT CHECK (usage_limit IS NULL OR usage_limit > 0),
    usage_count INT NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
    starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ends_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_offers_percentage_range CHECK (
        offer_type <> 'PERCENTAGE' OR (discount_value >= 1 AND discount_value <= 100)
    ),
    CONSTRAINT chk_offers_validity_window CHECK (
        ends_at IS NULL OR ends_at >= starts_at
    ),
    CONSTRAINT chk_offers_usage_count_limit CHECK (
        usage_limit IS NULL OR usage_count <= usage_limit
    )
);

-- Unique promo code per tenant (case-insensitive) when code is specified
CREATE UNIQUE INDEX IF NOT EXISTS uq_offers_tenant_code
    ON offers(tenant_id, LOWER(code))
    WHERE code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_offers_tenant_active
    ON offers(tenant_id, is_active, starts_at, ends_at);

-- 2. Offer Redemptions Audit Table
CREATE TABLE IF NOT EXISTS offer_redemptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    offer_id UUID NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    table_session_id UUID REFERENCES table_sessions(id) ON DELETE SET NULL,
    offer_code_snapshot VARCHAR(40),
    offer_name_snapshot VARCHAR(100) NOT NULL,
    discount_minor INT NOT NULL CHECK (discount_minor >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_offer_redemption_order UNIQUE (order_id)
);

CREATE INDEX IF NOT EXISTS idx_offer_redemptions_offer
    ON offer_redemptions(offer_id, created_at DESC);

-- 3. Extend orders with applied offer references
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS applied_offer_id UUID REFERENCES offers(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS applied_offer_code VARCHAR(40);

-- 4. Row-Level Security
ALTER TABLE offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE offer_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_offers_all" ON offers;
CREATE POLICY "staff_offers_all" ON offers
    FOR ALL USING (is_platform_admin() OR is_member_of_tenant(tenant_id))
    WITH CHECK (is_platform_admin() OR is_member_of_tenant(tenant_id));

DROP POLICY IF EXISTS "public_offers_select" ON offers;
CREATE POLICY "public_offers_select" ON offers
    FOR SELECT USING (
        is_active = true
        AND starts_at <= now()
        AND (ends_at IS NULL OR ends_at >= now())
    );

DROP POLICY IF EXISTS "staff_offer_redemptions_all" ON offer_redemptions;
CREATE POLICY "staff_offer_redemptions_all" ON offer_redemptions
    FOR ALL USING (is_platform_admin() OR is_member_of_tenant(tenant_id))
    WITH CHECK (is_platform_admin() OR is_member_of_tenant(tenant_id));
