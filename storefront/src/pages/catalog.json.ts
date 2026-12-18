---
import type { APIRoute } from 'astro';
import { getCatalog } from '../lib/catalog';

export const GET: APIRoute = async () => {
  const catalog = await getCatalog();
  const payload = {
    generatedAt: catalog.generatedAt,
    categories: catalog.categories,
    products: catalog.products.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      category_id: p.category_id,
      displayMinPrice: p.displayMinPrice,
      maxDiscountPct: p.maxDiscountPct,
      effectiveOutOfStock: p.effectiveOutOfStock,
      coverUrl: p.coverUrl,
      sort_order: p.sort_order,
      updated_at: p.updated_at,
    })),
  };

  return new Response(JSON.stringify(payload), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
