import { describe, expect, it } from 'vitest';
import {
  computeCatalog,
  computeProduct,
  PLACEHOLDER_IMAGE,
  type RawCategory,
  type RawProduct,
  type RawProductVariant,
} from './catalog';

function product(overrides: Partial<RawProduct> = {}): RawProduct {
  return {
    id: 'p1',
    slug: 'p1',
    name: 'SP',
    category_id: 'c1',
    base_price: 100_000,
    original_price: null,
    description: '',
    status: 'active',
    sort_order: 0,
    updated_at: '2026-12-19T00:00:00.000Z',
    images: [],
    specs: [],
    variants: [],
    ...overrides,
  };
}

function variant(overrides: Partial<RawProductVariant> = {}): RawProductVariant {
  return {
    id: 'v',
    name: 'V',
    price: 100_000,
    original_price: null,
    r2_key: null,
    image_url: null,
    status: 'active',
    sort_order: 0,
    ...overrides,
  };
}

const categoryMap = new Map<string, RawCategory>([
  ['c1', { id: 'c1', name: 'Áo', slug: 'ao', sort_order: 0 }],
]);

describe('computeProduct', () => {
  it('uses base_price and discount when there are no variants', () => {
    const p = computeProduct(product({ base_price: 100_000, original_price: 125_000 }), categoryMap);
    expect(p.displayMinPrice).toBe(100_000);
    expect(p.maxDiscountPct).toBe(20);
    expect(p.effectiveOutOfStock).toBe(false);
  });

  it('marks an out_of_stock product without variants as out of stock with no discount', () => {
    const p = computeProduct(
      product({ base_price: 100_000, original_price: 125_000, status: 'out_of_stock' }),
      categoryMap,
    );
    expect(p.effectiveOutOfStock).toBe(true);
    expect(p.maxDiscountPct).toBe(0);
  });

  it('prices from active variants and ignores out-of-stock ones for the discount', () => {
    const p = computeProduct(
      product({
        variants: [
          variant({ id: 'v1', price: 80_000, original_price: 100_000, status: 'active' }),
          variant({ id: 'v2', price: 50_000, original_price: 100_000, status: 'out_of_stock' }),
        ],
      }),
      categoryMap,
    );
    expect(p.displayMinPrice).toBe(80_000);
    expect(p.maxDiscountPct).toBe(20);
    expect(p.effectiveOutOfStock).toBe(false);
  });

  it('falls back to the min price of all variants when every variant is out of stock', () => {
    const p = computeProduct(
      product({
        variants: [
          variant({ id: 'v1', price: 50_000, original_price: 80_000, status: 'out_of_stock' }),
          variant({ id: 'v2', price: 70_000, original_price: 90_000, status: 'out_of_stock' }),
        ],
      }),
      categoryMap,
    );
    expect(p.displayMinPrice).toBe(50_000);
    expect(p.effectiveOutOfStock).toBe(true);
    expect(p.maxDiscountPct).toBe(0);
  });

  it('takes the highest discount among active variants', () => {
    const p = computeProduct(
      product({
        variants: [
          variant({ id: 'v1', price: 80_000, original_price: 100_000 }),
          variant({ id: 'v2', price: 90_000, original_price: 150_000 }),
        ],
      }),
      categoryMap,
    );
    expect(p.displayMinPrice).toBe(80_000);
    expect(p.maxDiscountPct).toBe(40);
  });

  it('stays out of stock when the product is out_of_stock even if variants are active', () => {
    const p = computeProduct(
      product({
        status: 'out_of_stock',
        variants: [
          variant({ id: 'v1', price: 80_000, original_price: 100_000, status: 'active' }),
          variant({ id: 'v2', price: 70_000, original_price: 90_000, status: 'active' }),
        ],
      }),
      categoryMap,
    );
    expect(p.effectiveOutOfStock).toBe(true);
    expect(p.maxDiscountPct).toBe(0);
    expect(p.displayMinPrice).toBe(70_000);
  });

  it('reports no discount when original_price is null or not above price', () => {
    expect(computeProduct(product({ original_price: null }), categoryMap).maxDiscountPct).toBe(0);
    expect(computeProduct(product({ original_price: 100_000 }), categoryMap).maxDiscountPct).toBe(0);
    expect(computeProduct(product({ original_price: 90_000 }), categoryMap).maxDiscountPct).toBe(0);
  });

  it('falls back to the placeholder image when there are no images', () => {
    expect(computeProduct(product({ images: [] }), categoryMap).coverUrl).toBe(PLACEHOLDER_IMAGE);

    const withImages = computeProduct(
      product({
        images: [
          { id: 'i1', r2_key: 'a.png', url: 'https://media.test/a.png', sort_order: 0 },
          { id: 'i2', r2_key: 'b.png', url: 'https://media.test/b.png', sort_order: 1 },
        ],
      }),
      categoryMap,
    );
    expect(withImages.coverUrl).toBe('https://media.test/a.png');
  });

  it('resolves category name and slug, returning null for missing or unknown categories', () => {
    expect(computeProduct(product({ category_id: 'c1' }), categoryMap)).toMatchObject({
      categoryName: 'Áo',
      categorySlug: 'ao',
    });
    expect(computeProduct(product({ category_id: null }), categoryMap)).toMatchObject({
      categoryName: null,
      categorySlug: null,
    });
    expect(computeProduct(product({ category_id: 'unknown' }), categoryMap)).toMatchObject({
      categoryName: null,
      categorySlug: null,
    });
  });
});

describe('computeCatalog', () => {
  it('maps an empty snapshot to an empty catalog', () => {
    const catalog = computeCatalog({
      version: 1,
      generated_at: '2026-12-19T00:00:00.000Z',
      categories: [],
      products: [],
    });
    expect(catalog).toEqual({
      generatedAt: '2026-12-19T00:00:00.000Z',
      categories: [],
      products: [],
    });
  });

  it('computes products against the snapshot categories', () => {
    const catalog = computeCatalog({
      version: 1,
      generated_at: '2026-12-19T00:00:00.000Z',
      categories: [{ id: 'c1', name: 'Áo', slug: 'ao', sort_order: 0 }],
      products: [product({ category_id: 'c1' })],
    });
    expect(catalog.products).toHaveLength(1);
    expect(catalog.products[0].categoryName).toBe('Áo');
    expect(catalog.products[0].categorySlug).toBe('ao');
  });
});
