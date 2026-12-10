-- Admin management: categories
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Import existing product categories without changing products
INSERT INTO categories (slug, name)
SELECT DISTINCT
    LOWER(TRIM(category)),
    INITCAP(REPLACE(LOWER(TRIM(category)), '-', ' '))
FROM products
WHERE category IS NOT NULL
  AND TRIM(category) <> ''
ON CONFLICT (slug) DO NOTHING;

-- Indexes for admin pages
CREATE INDEX IF NOT EXISTS idx_orders_created_at
    ON orders(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_status
    ON orders(status);

CREATE INDEX IF NOT EXISTS idx_products_stock
    ON products(stock);

CREATE INDEX IF NOT EXISTS idx_reviews_status
    ON reviews(status);

CREATE INDEX IF NOT EXISTS idx_contacts_status
    ON contacts(status);

-- Admin audit log
CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at
    ON admin_audit_logs(created_at DESC);
