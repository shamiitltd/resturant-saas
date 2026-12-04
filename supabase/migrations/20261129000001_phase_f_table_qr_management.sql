-- ==============================================================================
-- Phase F: Owner Table & QR Code Management (FR-OWN-02, FR-ORD-01)
-- ==============================================================================

-- 1. Extend restaurant_tables with floor section, table type, min capacity, notes & QR ordering toggle
ALTER TABLE restaurant_tables
    ADD COLUMN IF NOT EXISTS section VARCHAR(64) NOT NULL DEFAULT 'Main Dining',
    ADD COLUMN IF NOT EXISTS table_type VARCHAR(32) NOT NULL DEFAULT 'STANDARD',
    ADD COLUMN IF NOT EXISTS min_capacity INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS notes TEXT,
    ADD COLUMN IF NOT EXISTS allow_qr_ordering BOOLEAN NOT NULL DEFAULT true;

-- Ensure min_capacity <= capacity and capacity > 0
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_restaurant_tables_capacity'
    ) THEN
        ALTER TABLE restaurant_tables
            ADD CONSTRAINT chk_restaurant_tables_capacity
            CHECK (capacity >= 1 AND min_capacity >= 1 AND min_capacity <= capacity);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tables_section ON restaurant_tables(tenant_id, location_id, section);

-- 2. Extend RLS policies for restaurant_tables (owner/manager mutations) and qr_tokens
DROP POLICY IF EXISTS "staff_tables_modify" ON restaurant_tables;
CREATE POLICY "staff_tables_modify" ON restaurant_tables
    FOR ALL USING (is_platform_admin() OR is_member_of_tenant(tenant_id))
    WITH CHECK (is_platform_admin() OR is_member_of_tenant(tenant_id));

DROP POLICY IF EXISTS "staff_qr_tokens_select" ON qr_tokens;
CREATE POLICY "staff_qr_tokens_select" ON qr_tokens
    FOR SELECT USING (is_platform_admin() OR is_member_of_tenant(tenant_id));

DROP POLICY IF EXISTS "staff_qr_tokens_modify" ON qr_tokens;
CREATE POLICY "staff_qr_tokens_modify" ON qr_tokens
    FOR ALL USING (is_platform_admin() OR is_member_of_tenant(tenant_id))
    WITH CHECK (is_platform_admin() OR is_member_of_tenant(tenant_id));
