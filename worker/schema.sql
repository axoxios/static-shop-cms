-- Cloudflare D1 Schema for static-shop-cms
-- Idempotent initialization: wrangler d1 execute <DB_NAME> --file=./schema.sql
--
-- Design invariants (see DECISIONS.md):
--   - No `settings` table (branding lives in storefront/src/site.config.ts)
--   - No `deleted_at` columns (hard deletes only, guarded by explicit checks)
--   - `products.category_id` uses ON DELETE RESTRICT (no auto-nullify)
--   - Snapshot stores RAW catalog data only (derived fields computed in Astro)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
  base_price INTEGER NOT NULL DEFAULT 0 CHECK (base_price >= 0),
  original_price INTEGER CHECK (original_price IS NULL OR original_price >= 0),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'out_of_stock', 'hidden')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_products_category_id ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);
CREATE INDEX IF NOT EXISTS idx_products_sort_order ON products(sort_order, updated_at DESC);

CREATE TABLE IF NOT EXISTS product_images (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL,
  url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON product_images(product_id, sort_order);

CREATE TABLE IF NOT EXISTS product_specs (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_product_specs_product_id ON product_specs(product_id, sort_order);

CREATE TABLE IF NOT EXISTS product_variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  original_price INTEGER CHECK (original_price IS NULL OR original_price >= 0),
  r2_key TEXT,
  image_url TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'out_of_stock')),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_product_variants_product_id ON product_variants(product_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_product_variants_r2_key ON product_variants(r2_key);

-- Single-row published snapshot (raw data only, no history)
CREATE TABLE IF NOT EXISTS publish_snapshots (
  id TEXT PRIMARY KEY CHECK (id = 'current'),
  payload_json TEXT NOT NULL,
  published_revision INTEGER NOT NULL DEFAULT 0,
  published_at TEXT NOT NULL,
  deploy_status TEXT NOT NULL DEFAULT 'idle' CHECK (deploy_status IN ('idle', 'triggered', 'failed')),
  deploy_error TEXT,
  deploy_triggered_at TEXT
);

-- Operational metadata
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT OR IGNORE INTO meta (key, value) VALUES
  ('draft_revision', '0'),
  ('last_publish_attempt_at', '0'),
  ('login_fail_count', '0'),
  ('login_locked_until', '0'),
  ('last_used_totp_step', '0');
