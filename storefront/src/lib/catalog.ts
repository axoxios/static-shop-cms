export interface RawCategory {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
}

export interface RawProductImage {
  id: string;
  r2_key: string;
  url: string;
  sort_order: number;
}

export interface RawProductSpec {
  label: string;
  value: string;
  sort_order: number;
}

export interface RawProductVariant {
  id: string;
  name: string;
  price: number;
  original_price: number | null;
  r2_key: string | null;
  image_url: string | null;
  status: 'active' | 'out_of_stock';
  sort_order: number;
}

export interface RawProduct {
  id: string;
  slug: string;
  name: string;
  category_id: string | null;
  base_price: number;
  original_price: number | null;
  description: string;
  status: 'active' | 'out_of_stock';
  sort_order: number;
  updated_at: string;
  images: RawProductImage[];
  specs: RawProductSpec[];
  variants: RawProductVariant[];
}

export interface RawCatalogSnapshot {
  version: number;
  generated_at: string;
  categories: RawCategory[];
  products: RawProduct[];
}

export interface ComputedProduct extends RawProduct {
  coverUrl: string;
  displayMinPrice: number;
  maxDiscountPct: number;
  effectiveOutOfStock: boolean;
  categoryName: string | null;
  categorySlug: string | null;
}

export interface ComputedCatalog {
  generatedAt: string;
  categories: RawCategory[];
  products: ComputedProduct[];
}

export const PLACEHOLDER_IMAGE = '/placeholder-product.svg';
const CATALOG_FETCH_TIMEOUT_MS = 15_000;

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}₫`;
}

function calcDiscountPct(price: number, originalPrice: number | null): number {
  if (!originalPrice || originalPrice <= price || originalPrice <= 0) return 0;
  return Math.round(((originalPrice - price) / originalPrice) * 100);
}

/**
 * Compute derived pricing & stock status strictly at Astro build time (DECISIONS.md N2):
 * - Card displays `Giá từ {min}` from active variants; if all variants are out_of_stock
 *   (or no variants exist), fall back to min of all variants (or base_price).
 * - Sort low→high / high→low uses that exact `displayMinPrice`.
 * - Discount badge `-XX%` uses the highest discount among active items (0 if out of stock).
 * - If all variants are out_of_stock (or product.status === 'out_of_stock'), mark out of stock.
 */
export function computeProduct(raw: RawProduct, categoryMap: Map<string, RawCategory>): ComputedProduct {
  const cat = raw.category_id ? categoryMap.get(raw.category_id) : undefined;
  const coverUrl = raw.images[0]?.url || PLACEHOLDER_IMAGE;

  let displayMinPrice = raw.base_price;
  let effectiveOutOfStock = raw.status === 'out_of_stock';
  let maxDiscountPct = effectiveOutOfStock ? 0 : calcDiscountPct(raw.base_price, raw.original_price);

  if (raw.variants.length > 0) {
    const activeVariants = raw.variants.filter((v) => v.status === 'active');
    const allOutOfStock = activeVariants.length === 0;
    effectiveOutOfStock = raw.status === 'out_of_stock' || allOutOfStock;

    const pricePool = activeVariants.length > 0 ? activeVariants : raw.variants;
    displayMinPrice = Math.min(...pricePool.map((v) => v.price));

    maxDiscountPct =
      !effectiveOutOfStock && activeVariants.length > 0
        ? Math.max(...activeVariants.map((v) => calcDiscountPct(v.price, v.original_price)))
        : 0;
  }

  return {
    ...raw,
    coverUrl,
    displayMinPrice,
    maxDiscountPct,
    effectiveOutOfStock,
    categoryName: cat?.name ?? null,
    categorySlug: cat?.slug ?? null,
  };
}

let cachedPromise: Promise<ComputedCatalog> | null = null;

export async function getCatalog(): Promise<ComputedCatalog> {
  if (cachedPromise) return cachedPromise;
  cachedPromise = fetchAndComputeCatalog();
  return cachedPromise;
}

export function computeCatalog(raw: RawCatalogSnapshot): ComputedCatalog {
  const categoryMap = new Map(raw.categories.map((c) => [c.id, c]));
  return {
    generatedAt: raw.generated_at,
    categories: raw.categories,
    products: raw.products.map((p) => computeProduct(p, categoryMap)),
  };
}

export async function fetchAndComputeCatalog(): Promise<ComputedCatalog> {
  const workerUrl = (import.meta.env.WORKER_API_URL || process.env.WORKER_API_URL || '').trim().replace(/\/+$/g, '');
  const buildApiKey = (import.meta.env.BUILD_API_KEY || process.env.BUILD_API_KEY || '').trim();

  if (!workerUrl || !buildApiKey) {
    throw new Error(
      '[catalog] Missing required WORKER_API_URL or BUILD_API_KEY. Refusing to deploy an empty storefront.'
    );
  }

  const res = await fetch(`${workerUrl}/api/build/catalog`, {
    headers: { 'x-api-key': buildApiKey },
    signal: AbortSignal.timeout(CATALOG_FETCH_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`[catalog] Failed to fetch /api/build/catalog: HTTP ${res.status}`);
  }

  const raw = (await res.json()) as RawCatalogSnapshot;
  return computeCatalog(raw);
}
