-- ==============================================================================
-- Phase I: Persistent User Notifications System
-- ==============================================================================

CREATE TABLE IF NOT EXISTS user_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    location_id UUID REFERENCES locations(id) ON DELETE SET NULL,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    category VARCHAR(32) NOT NULL DEFAULT 'SYSTEM'
        CHECK (category IN ('ORDER', 'BILLING', 'SUBSCRIPTION', 'SYSTEM')),
    title VARCHAR(140) NOT NULL,
    body TEXT NOT NULL,
    action_url VARCHAR(255),
    is_read BOOLEAN NOT NULL DEFAULT false,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_unread
    ON user_notifications(user_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_notifications_tenant
    ON user_notifications(tenant_id, created_at DESC);

-- Row-Level Security: Users can only read/update their own notifications
ALTER TABLE user_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_notifications_select_own" ON user_notifications;
CREATE POLICY "user_notifications_select_own" ON user_notifications
    FOR SELECT USING (user_id = auth.uid() OR is_platform_admin());

DROP POLICY IF EXISTS "user_notifications_update_own" ON user_notifications;
CREATE POLICY "user_notifications_update_own" ON user_notifications
    FOR UPDATE USING (user_id = auth.uid() OR is_platform_admin())
    WITH CHECK (user_id = auth.uid() OR is_platform_admin());

DROP POLICY IF EXISTS "user_notifications_insert_service" ON user_notifications;
CREATE POLICY "user_notifications_insert_service" ON user_notifications
    FOR INSERT WITH CHECK (is_platform_admin());
