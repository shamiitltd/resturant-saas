-- Phase J: External Food-Delivery Channel Order Management & Integration Hub
-- Implements TRD Section 11.4 & PRD Section 6.4 (FR-EXT-01 through FR-EXT-10)

-- Allow unmapped external marketplace items in order_items without silent substitution
ALTER TABLE order_items ALTER COLUMN item_id DROP NOT NULL;

-- 1. External Channel Connections (per tenant & provider)
CREATE TABLE IF NOT EXISTS external_channel_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    provider VARCHAR(32) NOT NULL, -- ZOMATO, SWIGGY, UBER_EATS, AGGREGATOR_SANDBOX
    display_name VARCHAR(120) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'CONNECTED', -- CONNECTED, PENDING_APPROVAL, DISCONNECTED, ERROR
    credential_secret_ref VARCHAR(255), -- Reference to secret store; never raw credentials
    webhook_secret_hash VARCHAR(128), -- SHA-256 hash or HMAC verification key ref
    auto_accept_enabled BOOLEAN NOT NULL DEFAULT false,
    approved_at TIMESTAMPTZ,
    last_health_check_at TIMESTAMPTZ,
    last_event_at TIMESTAMPTZ,
    last_error TEXT,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_ext_conn_tenant_provider UNIQUE (tenant_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_ext_conn_tenant ON external_channel_connections(tenant_id);

-- 2. External Channel Outlets (maps provider outlet ID to tenant branch/location)
CREATE TABLE IF NOT EXISTS external_channel_outlets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    connection_id UUID NOT NULL REFERENCES external_channel_connections(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    provider VARCHAR(32) NOT NULL,
    provider_outlet_id VARCHAR(128) NOT NULL,
    provider_outlet_name VARCHAR(255),
    mapping_status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, INACTIVE, PENDING
    activated_at TIMESTAMPTZ DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_ext_outlet_provider_id UNIQUE (provider, provider_outlet_id)
);

CREATE INDEX IF NOT EXISTS idx_ext_outlets_tenant_loc ON external_channel_outlets(tenant_id, location_id);

-- 3. Durable Webhook Inbox (persisted before async/canonical processing)
CREATE TABLE IF NOT EXISTS external_webhook_inbox (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(32) NOT NULL,
    provider_event_id VARCHAR(160) NOT NULL,
    provider_outlet_id VARCHAR(128),
    event_type VARCHAR(64) NOT NULL,
    signature_valid BOOLEAN NOT NULL DEFAULT false,
    payload_hash VARCHAR(128) NOT NULL,
    raw_payload JSONB NOT NULL,
    processing_status VARCHAR(32) NOT NULL DEFAULT 'RECEIVED', -- RECEIVED, PROCESSED, DUPLICATE, FAILED
    error_message TEXT,
    attempt_count INT NOT NULL DEFAULT 1,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at TIMESTAMPTZ,
    CONSTRAINT uq_ext_webhook_provider_event UNIQUE (provider, provider_event_id)
);

CREATE INDEX IF NOT EXISTS idx_ext_webhook_status ON external_webhook_inbox(processing_status, received_at DESC);

-- 4. External Order Mappings (links canonical orders to marketplace metadata & financials)
CREATE TABLE IF NOT EXISTS external_order_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    internal_order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    connection_id UUID REFERENCES external_channel_connections(id) ON DELETE SET NULL,
    provider VARCHAR(32) NOT NULL,
    provider_outlet_id VARCHAR(128) NOT NULL,
    external_order_id VARCHAR(128) NOT NULL,
    external_order_code VARCHAR(64) NOT NULL,
    fulfilment_type VARCHAR(32) NOT NULL DEFAULT 'DELIVERY', -- DELIVERY, PICKUP, OTHER
    source_status VARCHAR(64) NOT NULL DEFAULT 'PLACED',
    acknowledgement_deadline TIMESTAMPTZ,
    acknowledged_at TIMESTAMPTZ,
    acknowledged_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    rejection_reason TEXT,
    packaging_charge_minor INT NOT NULL DEFAULT 0,
    delivery_charge_minor INT NOT NULL DEFAULT 0,
    commission_minor INT NOT NULL DEFAULT 0,
    provider_discount_minor INT NOT NULL DEFAULT 0,
    net_settlement_minor INT NOT NULL DEFAULT 0,
    provider_payment_mode VARCHAR(32) NOT NULL DEFAULT 'PREPAID', -- PREPAID, COD
    masked_customer_name VARCHAR(120),
    masked_customer_phone VARCHAR(40),
    delivery_address_summary TEXT,
    rider_status VARCHAR(64),
    raw_payload_ref UUID REFERENCES external_webhook_inbox(id) ON DELETE SET NULL,
    last_synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_ext_order_provider_id UNIQUE (provider, provider_outlet_id, external_order_id),
    CONSTRAINT uq_ext_order_internal UNIQUE (internal_order_id)
);

CREATE INDEX IF NOT EXISTS idx_ext_orders_tenant_loc ON external_order_mappings(tenant_id, location_id, created_at DESC);

-- 5. External Order Events (audit trail of inbound & normalized status events)
CREATE TABLE IF NOT EXISTS external_order_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    internal_order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    provider VARCHAR(32) NOT NULL,
    provider_event_id VARCHAR(160) NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    source_status VARCHAR(64) NOT NULL,
    normalized_status VARCHAR(64) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    payload_ref UUID REFERENCES external_webhook_inbox(id) ON DELETE SET NULL,
    processing_status VARCHAR(32) NOT NULL DEFAULT 'PROCESSED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ext_order_events_order ON external_order_events(internal_order_id, occurred_at DESC);

-- 6. Outbound Integration Delivery Attempts (idempotent accept/reject/status dispatch + retries)
CREATE TABLE IF NOT EXISTS integration_delivery_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    provider VARCHAR(32) NOT NULL,
    internal_order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    action VARCHAR(32) NOT NULL, -- ACCEPT, REJECT, STATUS_UPDATE
    idempotency_key VARCHAR(128) NOT NULL,
    request_ref JSONB,
    response_ref JSONB,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING', -- PENDING, ACKNOWLEDGED, RETRYING, DEAD_LETTER
    attempt_count INT NOT NULL DEFAULT 1,
    next_retry_at TIMESTAMPTZ,
    correlation_id VARCHAR(128),
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_ext_delivery_idempotency UNIQUE (tenant_id, action, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_ext_delivery_order ON integration_delivery_attempts(internal_order_id, created_at DESC);

-- 7. External Menu Item Mappings (explicit mapping; never silently substitutes master menu)
CREATE TABLE IF NOT EXISTS external_menu_item_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    provider VARCHAR(32) NOT NULL,
    provider_item_id VARCHAR(128) NOT NULL,
    provider_item_name VARCHAR(255) NOT NULL,
    internal_menu_item_id UUID REFERENCES menu_items(id) ON DELETE SET NULL,
    mapping_status VARCHAR(32) NOT NULL DEFAULT 'UNMAPPED', -- MAPPED, UNMAPPED, DISABLED
    last_published_version INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_ext_menu_map UNIQUE (tenant_id, location_id, provider, provider_item_id)
);

-- Enable Row Level Security on all tenant-scoped tables
ALTER TABLE external_channel_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_channel_outlets ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_order_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_delivery_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_menu_item_mappings ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_ext_connections ON external_channel_connections
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

CREATE POLICY tenant_isolation_ext_outlets ON external_channel_outlets
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

CREATE POLICY tenant_isolation_ext_orders ON external_order_mappings
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

CREATE POLICY tenant_isolation_ext_events ON external_order_events
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

CREATE POLICY tenant_isolation_ext_deliveries ON integration_delivery_attempts
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

CREATE POLICY tenant_isolation_ext_menu_map ON external_menu_item_mappings
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);
