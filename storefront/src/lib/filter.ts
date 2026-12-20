export type ActiveFilter =
  | { mode: 'all' }
  | { mode: 'category'; categoryId: string }
  | { mode: 'space'; spaceId: string; categoryIds: string[] };

export interface FilterItem {
  id: string;
  name: string;
  category_id: string | null;
  displayMinPrice: number;
  sort_order: number;
  updated_at: string;
  effectiveOutOfStock?: boolean;
}
export type PriceBucket = 'all' | 'lt3' | '3to10' | '10to20' | 'gte20';
export type SortKey = 'default' | 'price_asc' | 'price_desc';
export interface FilterState {
  query: string;
  filter: ActiveFilter;
  price: PriceBucket;
  sort: SortKey;
}

/** Bỏ dấu tiếng Việt, đổi Đ thành d, chữ thường. Cùng logic với index.astro. */
export function normalizeVi(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

const BUCKET_RANGES: Record<Exclude<PriceBucket, 'all'>, [number, number]> = {
  lt3: [0, 3_000_000],
  '3to10': [3_000_000, 10_000_000],
  '10to20': [10_000_000, 20_000_000],
  gte20: [20_000_000, Number.POSITIVE_INFINITY],
};

/** Khoảng nửa mở [min, max). */
export function priceInBucket(price: number, bucket: PriceBucket): boolean {
  if (bucket === 'all') return true;
  const [min, max] = BUCKET_RANGES[bucket];
  return price >= min && price < max;
}

function inMode<T extends FilterItem>(item: T, filter: ActiveFilter): boolean {
  if (filter.mode === 'all') return true;
  if (item.category_id === null) return false;
  if (filter.mode === 'category') return item.category_id === filter.categoryId;
  return filter.categoryIds.includes(item.category_id);
}

/** Lọc theo giá, chế độ danh mục, tìm kiếm, rồi sắp xếp. Trả mảng mới, không đổi items. */
export function filterAndSort<T extends FilterItem>(items: T[], state: FilterState): T[] {
  const q = normalizeVi(state.query.trim());

  const filtered = items.filter((item) => {
    if (state.price !== 'all' && !priceInBucket(item.displayMinPrice, state.price)) return false;
    if (!inMode(item, state.filter)) return false;
    if (q !== '' && !normalizeVi(item.name).includes(q)) return false;
    return true;
  });

  // Out-of-stock không bị đẩy xuống cuối (DECISIONS.md N2).
  return filtered.sort((a, b) => {
    if (state.sort === 'price_asc' && a.displayMinPrice !== b.displayMinPrice) {
      return a.displayMinPrice - b.displayMinPrice;
    }
    if (state.sort === 'price_desc' && a.displayMinPrice !== b.displayMinPrice) {
      return b.displayMinPrice - a.displayMinPrice;
    }
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return b.updated_at.localeCompare(a.updated_at);
  });
}
