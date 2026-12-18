export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface Env {
  DB: D1Database;
  IMAGES: R2Bucket;
  ASSETS: Fetcher;

  // Vars
  R2_PUBLIC_URL: string;
  ADMIN_ORIGIN: string;
  LOG_LEVEL?: string;

  // Secrets (fail-closed: missing TOTP_SECRETS or JWT_SECRET returns 503)
  TOTP_SECRETS?: string;
  JWT_SECRET?: string;
  BUILD_API_KEY?: string;
  PAGES_DEPLOY_HOOK_URL?: string;
}

export type ProductStatus = 'active' | 'out_of_stock' | 'hidden';
export type VariantStatus = 'active' | 'out_of_stock';
export type DeployStatus = 'idle' | 'triggered' | 'failed';

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
  created_at: string;
}

export interface ProductImageRecord {
  id: string;
  product_id: string;
  r2_key: string;
  url: string;
  sort_order: number;
}

export interface ProductSpecRecord {
  id: string;
  product_id: string;
  label: string;
  value: string;
  sort_order: number;
}

export interface ProductVariantRecord {
  id: string;
  product_id: string;
  name: string;
  price: number;
  original_price: number | null;
  r2_key: string | null;
  image_url: string | null;
  status: VariantStatus;
  sort_order: number;
}

export interface ProductRecord {
  id: string;
  slug: string;
  name: string;
  category_id: string | null;
  base_price: number;
  original_price: number | null;
  description: string;
  status: ProductStatus;
  sort_order: number;
  updated_at: string;
}

export interface ProductFull extends ProductRecord {
  images: ProductImageRecord[];
  specs: ProductSpecRecord[];
  variants: ProductVariantRecord[];
}

/**
 * Raw published catalog snapshot stored in D1 `publish_snapshots.payload_json`.
 * No derived fields (min_price, max_price, max_discount_pct, effective out-of-stock)
 * are stored here; Astro calculates those at build time.
 */
export interface RawCatalogSnapshot {
  version: 1;
  generated_at: string;
  categories: Array<{
    id: string;
    name: string;
    slug: string;
    sort_order: number;
  }>;
  products: Array<{
    id: string;
    slug: string;
    name: string;
    category_id: string | null;
    base_price: number;
    original_price: number | null;
    description: string;
    status: Exclude<ProductStatus, 'hidden'>;
    sort_order: number;
    updated_at: string;
    images: Array<{
      id: string;
      r2_key: string;
      url: string;
      sort_order: number;
    }>;
    specs: Array<{
      label: string;
      value: string;
      sort_order: number;
    }>;
    variants: Array<{
      id: string;
      name: string;
      price: number;
      original_price: number | null;
      r2_key: string | null;
      image_url: string | null;
      status: VariantStatus;
      sort_order: number;
    }>;
  }>;
}
