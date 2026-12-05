-- Phase K: No-Code Content Builder, Theme Templates & Versioning
-- Implements PRD FR-OWN-05, FR-OWN-06, BR-13 & TRD Section 8.2 / Data Model

-- 1. Tenant Sites (theme preset, accent, branding metadata per tenant)
CREATE TABLE IF NOT EXISTS tenant_sites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    theme_preset VARCHAR(32) NOT NULL DEFAULT 'WARM_LINEN',
    accent_color VARCHAR(16) NOT NULL DEFAULT '#C84B1F',
    tagline VARCHAR(180),
    logo_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_tenant_sites_tenant UNIQUE (tenant_id)
);

-- 2. Site Pages (draft configuration + pointer to active published version)
CREATE TABLE IF NOT EXISTS site_pages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id UUID NOT NULL REFERENCES tenant_sites(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    slug VARCHAR(64) NOT NULL DEFAULT 'home',
    title VARCHAR(120) NOT NULL DEFAULT 'Storefront Home',
    draft_theme_preset VARCHAR(32) NOT NULL DEFAULT 'WARM_LINEN',
    draft_accent_color VARCHAR(16) NOT NULL DEFAULT '#C84B1F',
    draft_blocks JSONB NOT NULL DEFAULT '[]'::jsonb,
    published_version_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_site_pages_tenant_slug UNIQUE (tenant_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_site_pages_tenant ON site_pages(tenant_id);

-- 3. Content Blocks (normalized block rows for current draft)
CREATE TABLE IF NOT EXISTS content_blocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    page_id UUID NOT NULL REFERENCES site_pages(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    block_key VARCHAR(64) NOT NULL,
    block_type VARCHAR(40) NOT NULL,
    schema_version INT NOT NULL DEFAULT 1,
    sort_order INT NOT NULL DEFAULT 0,
    is_visible BOOLEAN NOT NULL DEFAULT true,
    props JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_content_blocks_page ON content_blocks(page_id, sort_order ASC);

-- 4. Content Versions (immutable published snapshots + audit metadata)
CREATE TABLE IF NOT EXISTS content_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    page_id UUID NOT NULL REFERENCES site_pages(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    version_number INT NOT NULL,
    theme_preset VARCHAR(32) NOT NULL,
    accent_color VARCHAR(16) NOT NULL,
    blocks_snapshot JSONB NOT NULL,
    change_summary VARCHAR(255),
    published_by UUID,
    published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_content_versions_page_num UNIQUE (page_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_content_versions_page ON content_versions(page_id, version_number DESC);

-- 5. Published Versions (active published pointer per page)
CREATE TABLE IF NOT EXISTS published_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    page_id UUID NOT NULL REFERENCES site_pages(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    version_id UUID NOT NULL REFERENCES content_versions(id) ON DELETE CASCADE,
    published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_published_versions_page UNIQUE (page_id)
);

-- Enable Row Level Security
ALTER TABLE tenant_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE content_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE content_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE published_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_tenant_sites ON tenant_sites
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

CREATE POLICY tenant_isolation_site_pages ON site_pages
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

CREATE POLICY tenant_isolation_content_blocks ON content_blocks
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

CREATE POLICY tenant_isolation_content_versions ON content_versions
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

CREATE POLICY tenant_isolation_published_versions ON published_versions
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);
