-- Phase L: Rich Menu Items, Serving Size Variants, Spice Levels, and Meal/Thali Components
-- Backward-compatible additive migration

ALTER TABLE menu_items
  ADD COLUMN IF NOT EXISTS item_type VARCHAR(32) NOT NULL DEFAULT 'REGULAR_FOOD',
  ADD COLUMN IF NOT EXISTS food_type VARCHAR(16) NOT NULL DEFAULT 'VEG',
  ADD COLUMN IF NOT EXISTS spice_applicable BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS spice_level VARCHAR(24),
  ADD COLUMN IF NOT EXISTS custom_spice_label VARCHAR(64),
  ADD COLUMN IF NOT EXISTS available_days JSONB NOT NULL DEFAULT '["MON","TUE","WED","THU","FRI","SAT","SUN"]'::jsonb,
  ADD COLUMN IF NOT EXISTS availability_note VARCHAR(160);

-- Backfill food_type from existing is_vegetarian flag
UPDATE menu_items
SET food_type = CASE WHEN is_vegetarian THEN 'VEG' ELSE 'NON_VEG' END
WHERE food_type IS NULL OR food_type NOT IN ('VEG', 'NON_VEG', 'VEGAN', 'EGG');

-- Serving Size Variants (e.g. 250 ml ₹80 / 500 ml ₹140, Half Plate ₹120 / Full Plate ₹220)
CREATE TABLE IF NOT EXISTS menu_item_variants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    label VARCHAR(120) NOT NULL,
    quantity_value NUMERIC(10, 2),
    unit VARCHAR(32),
    price_minor INT NOT NULL CHECK (price_minor >= 0),
    is_default BOOLEAN NOT NULL DEFAULT false,
    is_available BOOLEAN NOT NULL DEFAULT true,
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_menu_item_variants_item ON menu_item_variants(item_id, display_order ASC);

-- Meal / Thali / Combo Components
CREATE TABLE IF NOT EXISTS menu_item_meal_components (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    component_name VARCHAR(160) NOT NULL,
    quantity_label VARCHAR(64) NOT NULL DEFAULT '1',
    is_optional BOOLEAN NOT NULL DEFAULT false,
    allow_customer_choice BOOLEAN NOT NULL DEFAULT false,
    choice_options JSONB NOT NULL DEFAULT '[]'::jsonb,
    extra_price_minor INT NOT NULL DEFAULT 0 CHECK (extra_price_minor >= 0),
    is_available BOOLEAN NOT NULL DEFAULT true,
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_menu_item_meal_comp_item ON menu_item_meal_components(item_id, display_order ASC);

-- Enable Row Level Security
ALTER TABLE menu_item_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_item_meal_components ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_menu_item_variants ON menu_item_variants
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);

CREATE POLICY tenant_isolation_menu_item_meal_components ON menu_item_meal_components
    USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid);
