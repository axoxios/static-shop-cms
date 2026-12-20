import { describe, expect, it } from 'vitest';
import { filterAndSort, normalizeVi, priceInBucket, type FilterItem, type FilterState } from './filter';

function item(overrides: Partial<FilterItem> & { id: string; name: string }): FilterItem {
  return {
    category_id: null,
    displayMinPrice: 0,
    sort_order: 0,
    updated_at: '2026-12-19T00:00:00.000Z',
    ...overrides,
  };
}

const ALL: FilterState = { query: '', filter: { mode: 'all' }, price: 'all', sort: 'default' };

describe('normalizeVi', () => {
  it('bỏ dấu: Bàn ăn thành ban an', () => {
    expect(normalizeVi('Bàn ăn')).toBe('ban an');
  });

  it('không dấu khớp được với có dấu', () => {
    expect(normalizeVi('Bàn ăn').includes(normalizeVi('ban an'))).toBe(true);
  });

  it('bỏ dấu và đổi Đ hoa thành d', () => {
    expect(normalizeVi('Đèn bàn')).toBe('den ban');
  });

  it('idempotent', () => {
    const x = 'Đèn Bàn';
    expect(normalizeVi(normalizeVi(x))).toBe(normalizeVi(x));
  });
});

describe('priceInBucket', () => {
  it('nửa mở [min, max): 10 triệu thuộc 10–20', () => {
    expect(priceInBucket(10_000_000, '10to20')).toBe(true);
  });

  it('nửa mở [min, max): 10 triệu không thuộc 3–10', () => {
    expect(priceInBucket(10_000_000, '3to10')).toBe(false);
  });

  it('3 triệu không thuộc lt3', () => {
    expect(priceInBucket(3_000_000, 'lt3')).toBe(false);
  });

  it('3 triệu thuộc 3to10', () => {
    expect(priceInBucket(3_000_000, '3to10')).toBe(true);
  });

  it('20 triệu không thuộc 10to20', () => {
    expect(priceInBucket(20_000_000, '10to20')).toBe(false);
  });

  it('20 triệu thuộc gte20', () => {
    expect(priceInBucket(20_000_000, 'gte20')).toBe(true);
  });

  it('19.999.999 không thuộc gte20', () => {
    expect(priceInBucket(19_999_999, 'gte20')).toBe(false);
  });

  it('bucket all luôn đúng với 0 và 1e12', () => {
    expect(priceInBucket(0, 'all')).toBe(true);
    expect(priceInBucket(1e12, 'all')).toBe(true);
  });
});

describe('filterAndSort', () => {
  it('query zzzzz trả rỗng', () => {
    const items = [item({ id: 'a', name: 'Bàn ăn' })];
    expect(filterAndSort(items, { ...ALL, query: 'zzzzz' })).toEqual([]);
  });

  it('query rỗng và toàn khoảng trắng trả toàn bộ', () => {
    const items = [item({ id: 'a', name: 'Bàn ăn' }), item({ id: 'b', name: 'Ghế gỗ' })];
    expect(filterAndSort(items, { ...ALL, query: '' })).toHaveLength(2);
    expect(filterAndSort(items, { ...ALL, query: '   ' })).toHaveLength(2);
  });

  it('query có khoảng trắng thừa khớp như query đã trim', () => {
    const items = [item({ id: 'a', name: 'Bàn ăn' }), item({ id: 'b', name: 'Ghế gỗ' })];
    const padded = filterAndSort(items, { ...ALL, query: '  ban an  ' }).map((i) => i.id);
    const plain = filterAndSort(items, { ...ALL, query: 'ban an' }).map((i) => i.id);
    expect(padded).toEqual(plain);
    expect(plain).toEqual(['a']);
  });

  it('price_asc, cùng giá, khác sort_order: theo sort_order', () => {
    const items = [
      item({ id: 'a', name: 'A', displayMinPrice: 5, sort_order: 2 }),
      item({ id: 'b', name: 'B', displayMinPrice: 5, sort_order: 1 }),
    ];
    const out = filterAndSort(items, { ...ALL, sort: 'price_asc' }).map((i) => i.id);
    expect(out).toEqual(['b', 'a']);
  });

  it('price_asc, cùng giá và sort_order, khác updated_at: updated_at mới hơn đứng trước', () => {
    const items = [
      item({ id: 'old', name: 'Cũ', displayMinPrice: 5, sort_order: 1, updated_at: '2026-12-01T00:00:00.000Z' }),
      item({ id: 'new', name: 'Mới', displayMinPrice: 5, sort_order: 1, updated_at: '2026-12-10T00:00:00.000Z' }),
    ];
    const out = filterAndSort(items, { ...ALL, sort: 'price_asc' }).map((i) => i.id);
    expect(out).toEqual(['new', 'old']);
  });

  it('price_desc, cùng giá: áp dụng cùng quy tắc tie-break', () => {
    const items = [
      item({ id: 'old', name: 'Cũ', displayMinPrice: 5, sort_order: 1, updated_at: '2026-12-01T00:00:00.000Z' }),
      item({ id: 'new', name: 'Mới', displayMinPrice: 5, sort_order: 1, updated_at: '2026-12-10T00:00:00.000Z' }),
    ];
    const out = filterAndSort(items, { ...ALL, sort: 'price_desc' }).map((i) => i.id);
    expect(out).toEqual(['new', 'old']);
  });

  it('sort default: sort_order tăng dần, rồi updated_at giảm dần', () => {
    const items = [
      item({ id: 'x', name: 'X', sort_order: 2, updated_at: '2026-12-10T00:00:00.000Z' }),
      item({ id: 'y', name: 'Y', sort_order: 1, updated_at: '2026-12-01T00:00:00.000Z' }),
      item({ id: 'z', name: 'Z', sort_order: 1, updated_at: '2026-12-15T00:00:00.000Z' }),
    ];
    const out = filterAndSort(items, ALL).map((i) => i.id);
    expect(out).toEqual(['z', 'y', 'x']);
  });

  it('category_id null, mode all: có trong kết quả', () => {
    const items = [item({ id: 'a', name: 'Không danh mục', category_id: null })];
    expect(filterAndSort(items, ALL).map((i) => i.id)).toEqual(['a']);
  });

  it('category_id null, mode category: không có', () => {
    const items = [item({ id: 'a', name: 'Không danh mục', category_id: null })];
    const state: FilterState = { ...ALL, filter: { mode: 'category', categoryId: 'cat-a' } };
    expect(filterAndSort(items, state)).toEqual([]);
  });

  it('category_id null, mode space: không có', () => {
    const items = [item({ id: 'a', name: 'Không danh mục', category_id: null })];
    const state: FilterState = { ...ALL, filter: { mode: 'space', spaceId: 'sp', categoryIds: ['cat-a', 'cat-b'] } };
    expect(filterAndSort(items, state)).toEqual([]);
  });

  it('mode space với categoryIds: chỉ item thuộc cat-a hoặc cat-b', () => {
    const items = [
      item({ id: 'a', name: 'A', category_id: 'cat-a' }),
      item({ id: 'b', name: 'B', category_id: 'cat-b' }),
      item({ id: 'c', name: 'C', category_id: 'cat-c' }),
    ];
    const state: FilterState = { ...ALL, filter: { mode: 'space', spaceId: 'sp', categoryIds: ['cat-a', 'cat-b'] } };
    const out = filterAndSort(items, state).map((i) => i.id);
    expect(out.sort()).toEqual(['a', 'b']);
  });

  it('mode category: chỉ item cat-a', () => {
    const items = [
      item({ id: 'a', name: 'A', category_id: 'cat-a' }),
      item({ id: 'b', name: 'B', category_id: 'cat-b' }),
    ];
    const state: FilterState = { ...ALL, filter: { mode: 'category', categoryId: 'cat-a' } };
    expect(filterAndSort(items, state).map((i) => i.id)).toEqual(['a']);
  });

  it('AND: mode category cat-a, price 3to10, query ban — chỉ item thỏa cả ba', () => {
    const items = [
      item({ id: 'ok', name: 'Bàn ăn', category_id: 'cat-a', displayMinPrice: 5_000_000 }),
      item({ id: 'wrongCat', name: 'Bàn trà', category_id: 'cat-b', displayMinPrice: 5_000_000 }),
      item({ id: 'wrongPrice', name: 'Bàn làm việc', category_id: 'cat-a', displayMinPrice: 15_000_000 }),
      item({ id: 'wrongQuery', name: 'Ghế gỗ', category_id: 'cat-a', displayMinPrice: 5_000_000 }),
    ];
    const state: FilterState = {
      query: 'ban',
      filter: { mode: 'category', categoryId: 'cat-a' },
      price: '3to10',
      sort: 'default',
    };
    expect(filterAndSort(items, state).map((i) => i.id)).toEqual(['ok']);
  });

  it('out-of-stock không bị đẩy xuống cuối, giữ thứ tự sort_order', () => {
    const items = [
      item({ id: 'hetHang', name: 'Hết hàng', sort_order: 1, effectiveOutOfStock: true }),
      item({ id: 'conHang', name: 'Còn hàng', sort_order: 2, effectiveOutOfStock: false }),
    ];
    expect(filterAndSort(items, ALL).map((i) => i.id)).toEqual(['hetHang', 'conHang']);
  });

  it('price all, query rỗng, mode all: trả đủ và giữ thứ tự khi cùng sort_order và updated_at', () => {
    const items = [
      item({ id: 'a', name: 'A', sort_order: 0 }),
      item({ id: 'b', name: 'B', sort_order: 0 }),
      item({ id: 'c', name: 'C', sort_order: 0 }),
    ];
    expect(filterAndSort(items, ALL).map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });
});
