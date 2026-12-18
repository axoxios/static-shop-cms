import { Hono } from 'hono';
import { clearSessionCookie, constantTimeEqual, getAuthConfigError, isAuthenticatedRequest, isValidAdminOrigin, setSessionCookie, signSessionJwt, verifyTotpCode } from './auth';
import { createLogger } from './logger';
import { executePublish, getPublishStatus, retryDeployHook } from './publish';
import type { CategoryRecord, Env, ProductFull, ProductImageRecord, ProductRecord, ProductSpecRecord, ProductStatus, ProductVariantRecord, VariantStatus } from './types';
import { UploadError, uploadImageToR2 } from './upload';

const app = new Hono<{ Bindings: Env }>();

function slugify(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
function parseNonNegativeInt(v: unknown, f: string): { ok: true; value: number } | { ok: false; error: string } {
  const n = Number(v);
  if (v === '' || v === null || v === undefined || !Number.isFinite(n) || n < 0) return { ok: false, error: `${f} phải là số không âm hợp lệ.` };
  return { ok: true, value: Math.round(n) };
}
function parseNullableNonNegativeInt(v: unknown, f: string): { ok: true; value: number | null } | { ok: false; error: string } {
  if (v === null || v === undefined || v === '') return { ok: true, value: null };
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return { ok: false, error: `${f} phải là số không âm hợp lệ.` };
  return { ok: true, value: Math.round(n) };
}
function isValidR2ImageRef(env: Env, r2Key: string, url: string): boolean {
  if (!r2Key.startsWith('products/')) return false;
  const base = (env.R2_PUBLIC_URL ?? '').trim().replace(/\/+$/g, '');
  return base ? url.startsWith(`${base}/`) : url.startsWith('https://') || url.startsWith('http://');
}
const isProductStatus = (v: unknown): v is ProductStatus => v === 'active' || v === 'out_of_stock' || v === 'hidden';
const isVariantStatus = (v: unknown): v is VariantStatus => v === 'active' || v === 'out_of_stock';
const bumpDraftRevisionStmt = (env: Env) => env.DB.prepare(`INSERT INTO meta (key, value) VALUES ('draft_revision', '1') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)`);

async function loadProductsFull(env: Env, singleId?: string): Promise<ProductFull[]> {
  const prodRes = await (singleId ? env.DB.prepare(`SELECT * FROM products WHERE id = ?`).bind(singleId) : env.DB.prepare(`SELECT * FROM products ORDER BY sort_order ASC, updated_at DESC`)).all<ProductRecord>();
  if (prodRes.results.length === 0) return [];
  const [imgs, specs, vars] = await Promise.all([
    (singleId ? env.DB.prepare(`SELECT * FROM product_images WHERE product_id = ? ORDER BY sort_order ASC`).bind(singleId) : env.DB.prepare(`SELECT * FROM product_images ORDER BY sort_order ASC`)).all<ProductImageRecord>(),
    (singleId ? env.DB.prepare(`SELECT * FROM product_specs WHERE product_id = ? ORDER BY sort_order ASC`).bind(singleId) : env.DB.prepare(`SELECT * FROM product_specs ORDER BY sort_order ASC`)).all<ProductSpecRecord>(),
    (singleId ? env.DB.prepare(`SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort_order ASC`).bind(singleId) : env.DB.prepare(`SELECT * FROM product_variants ORDER BY sort_order ASC`)).all<ProductVariantRecord>(),
  ]);
  const iM = new Map<string, ProductImageRecord[]>(), sM = new Map<string, ProductSpecRecord[]>(), vM = new Map<string, ProductVariantRecord[]>();
  for (const r of imgs.results) { const a = iM.get(r.product_id) ?? []; a.push(r); iM.set(r.product_id, a); }
  for (const r of specs.results) { const a = sM.get(r.product_id) ?? []; a.push(r); sM.set(r.product_id, a); }
  for (const r of vars.results) { const a = vM.get(r.product_id) ?? []; a.push(r); vM.set(r.product_id, a); }
  return prodRes.results.map((p) => ({ ...p, images: iM.get(p.id) ?? [], specs: sM.get(p.id) ?? [], variants: vM.get(p.id) ?? [] }));
}

app.onError((err, c) => {
  createLogger(c.env.LOG_LEVEL).error('unhandled_error', { path: c.req.path, method: c.req.method, error: err instanceof Error ? err.message : String(err) });
  return c.json({ error: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại.' }, 500);
});

app.use('/api/*', async (c, next) => { await next(); c.header('X-Content-Type-Options', 'nosniff'); c.header('X-Frame-Options', 'DENY'); c.header('Cache-Control', 'no-store'); });
app.get('/', (c) => c.redirect('/admin/', 302));
app.get('/admin', (c) => c.redirect('/admin/', 302));
app.get('/api/health', (c) => c.json({ ok: true, service: 'static-shop-cms-worker' }));

app.get('/api/build/catalog', async (c) => {
  const logger = createLogger(c.env.LOG_LEVEL);
  const expected = c.env.BUILD_API_KEY?.trim() ?? '';
  const provided = c.req.header('x-api-key')?.trim() ?? '';
  if (!expected) { logger.error('build_api_key_missing'); return c.json({ error: 'BUILD_API_KEY chưa được cấu hình.' }, 503); }
  if (!provided || !constantTimeEqual(provided, expected)) { logger.warn('build_api_unauthorized'); return c.json({ error: 'Unauthorized' }, 401); }
  const row = await c.env.DB.prepare(`SELECT payload_json FROM publish_snapshots WHERE id = 'current'`).first<{ payload_json: string }>();
  if (!row) return c.json({ version: 1, generated_at: new Date().toISOString(), categories: [], products: [] });
  return c.body(row.payload_json, 200, { 'Content-Type': 'application/json; charset=utf-8' });
});

app.get('/api/auth/status', async (c) => {
  const configError = getAuthConfigError(c.env);
  if (configError) return c.json({ authConfigured: false, authenticated: false, error: configError }, 503);
  return c.json({ authConfigured: true, authenticated: await isAuthenticatedRequest(c) });
});

app.post('/api/auth/login', async (c) => {
  const logger = createLogger(c.env.LOG_LEVEL);
  const configError = getAuthConfigError(c.env);
  if (configError) return c.json({ error: configError }, 503);
  if (!isValidAdminOrigin(c)) return c.json({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  let body: { code?: string } = {};
  try { body = await c.req.json(); } catch { return c.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400); }
  const result = await verifyTotpCode(c.env, String(body.code ?? ''));
  if (!result.ok) { logger.warn('auth_login_failed', { status: result.status }); return c.json({ error: result.error }, result.status); }
  setSessionCookie(c, await signSessionJwt(c.env.JWT_SECRET!.trim()));
  logger.info('auth_login_success', { secretIndex: result.secretIndex });
  return c.json({ authenticated: true });
});

app.post('/api/auth/logout', (c) => {
  if (!isValidAdminOrigin(c)) return c.json({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  clearSessionCookie(c);
  return c.json({ authenticated: false });
});

app.use('/api/admin/*', async (c, next) => {
  const configError = getAuthConfigError(c.env);
  if (configError) return c.json({ error: configError }, 503);
  if (!(await isAuthenticatedRequest(c))) return c.json({ error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' }, 401);
  if (['POST', 'PUT', 'DELETE'].includes(c.req.method.toUpperCase()) && !isValidAdminOrigin(c)) return c.json({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  await next();
});

app.get('/api/admin/categories', async (c) => {
  const res = await c.env.DB.prepare(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count FROM categories c ORDER BY c.sort_order ASC, c.name ASC`).all();
  return c.json({ categories: res.results });
});

app.post('/api/admin/categories', async (c) => {
  let body: { name?: string; slug?: string; sort_order?: number };
  try { body = await c.req.json(); } catch { return c.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400); }
  const name = String(body.name ?? '').trim();
  if (!name) return c.json({ error: 'Tên danh mục không được để trống.' }, 400);
  const slug = slugify(String(body.slug ?? '') || name);
  if (!slug) return c.json({ error: 'Slug danh mục không hợp lệ.' }, 400);
  const sortOrderRes = body.sort_order === undefined ? { ok: true as const, value: 0 } : parseNonNegativeInt(body.sort_order, 'Thứ tự danh mục');
  if (!sortOrderRes.ok) return c.json({ error: sortOrderRes.error }, 400);
  const id = crypto.randomUUID();
  try { await c.env.DB.batch([c.env.DB.prepare(`INSERT INTO categories (id, name, slug, sort_order) VALUES (?, ?, ?, ?)`).bind(id, name, slug, sortOrderRes.value), bumpDraftRevisionStmt(c.env)]); }
  catch (err) { if ((err instanceof Error ? err.message : '').includes('UNIQUE')) return c.json({ error: `Slug "${slug}" đã tồn tại.` }, 409); throw err; }
  return c.json({ category: await c.env.DB.prepare(`SELECT * FROM categories WHERE id = ?`).bind(id).first() }, 201);
});

app.put('/api/admin/categories/:id', async (c) => {
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare(`SELECT * FROM categories WHERE id = ?`).bind(id).first<CategoryRecord>();
  if (!existing) return c.json({ error: 'Không tìm thấy danh mục.' }, 404);
  let body: { name?: string; slug?: string; sort_order?: number };
  try { body = await c.req.json(); } catch { return c.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400); }
  const name = String(body.name ?? existing.name).trim();
  if (!name) return c.json({ error: 'Tên danh mục không được để trống.' }, 400);
  const slug = slugify(String(body.slug ?? existing.slug));
  if (!slug) return c.json({ error: 'Slug danh mục không hợp lệ.' }, 400);
  const sortOrderRes = body.sort_order === undefined ? { ok: true as const, value: existing.sort_order } : parseNonNegativeInt(body.sort_order, 'Thứ tự danh mục');
  if (!sortOrderRes.ok) return c.json({ error: sortOrderRes.error }, 400);
  try { await c.env.DB.batch([c.env.DB.prepare(`UPDATE categories SET name = ?, slug = ?, sort_order = ? WHERE id = ?`).bind(name, slug, sortOrderRes.value, id), bumpDraftRevisionStmt(c.env)]); }
  catch (err) { if ((err instanceof Error ? err.message : '').includes('UNIQUE')) return c.json({ error: `Slug "${slug}" đã tồn tại.` }, 409); throw err; }
  return c.json({ category: await c.env.DB.prepare(`SELECT * FROM categories WHERE id = ?`).bind(id).first() });
});

app.delete('/api/admin/categories/:id', async (c) => {
  const id = c.req.param('id');
  const countRow = await c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM products WHERE category_id = ?`).bind(id).first<{ cnt: number }>();
  if (Number(countRow?.cnt ?? 0) > 0) return c.json({ error: `Danh mục đang có ${countRow!.cnt} sản phẩm` }, 409);
  if (!(await c.env.DB.prepare(`SELECT id FROM categories WHERE id = ?`).bind(id).first())) return c.json({ error: 'Không tìm thấy danh mục.' }, 404);
  try { await c.env.DB.batch([c.env.DB.prepare(`DELETE FROM categories WHERE id = ?`).bind(id), bumpDraftRevisionStmt(c.env)]); }
  catch (err) { if ((err instanceof Error ? err.message : '').includes('FOREIGN KEY')) return c.json({ error: 'Danh mục đang được sản phẩm sử dụng, không thể xóa.' }, 409); throw err; }
  return c.json({ deleted: true });
});

app.get('/api/admin/products', async (c) => c.json({ products: await loadProductsFull(c.env) }));
app.get('/api/admin/products/:id', async (c) => {
  const p = await loadProductsFull(c.env, c.req.param('id'));
  return p.length === 0 ? c.json({ error: 'Không tìm thấy sản phẩm.' }, 404) : c.json({ product: p[0] });
});

interface ProductWriteInput {
  slug?: string; name?: string; category_id?: string | null; base_price?: number; original_price?: number | null; description?: string; status?: ProductStatus; sort_order?: number;
  images?: Array<{ id?: string; r2_key: string; url: string; sort_order?: number }>;
  specs?: Array<{ id?: string; label: string; value: string; sort_order?: number }>;
  variants?: Array<{ id?: string; name: string; price: number; original_price?: number | null; r2_key?: string | null; image_url?: string | null; status?: VariantStatus; sort_order?: number }>;
}

async function writeProductTransaction(env: Env, id: string, body: ProductWriteInput, isCreate: boolean) {
  const existing = isCreate ? null : await env.DB.prepare(`SELECT * FROM products WHERE id = ?`).bind(id).first<ProductRecord>();
  if (!isCreate && !existing) return { status: 404 as const, error: 'Không tìm thấy sản phẩm.' };
  const name = String(body.name ?? existing?.name ?? '').trim();
  if (!name) return { status: 400 as const, error: 'Tên sản phẩm không được để trống.' };
  const slug = slugify(String(body.slug ?? existing?.slug ?? '') || name);
  if (!slug) return { status: 400 as const, error: 'Slug sản phẩm không hợp lệ.' };
  const categoryId = body.category_id === undefined ? (existing?.category_id ?? null) : body.category_id || null;
  if (categoryId && !(await env.DB.prepare(`SELECT id FROM categories WHERE id = ?`).bind(categoryId).first())) return { status: 400 as const, error: 'Danh mục không tồn tại.' };

  const basePriceRes = body.base_price === undefined ? { ok: true as const, value: existing?.base_price ?? 0 } : parseNonNegativeInt(body.base_price, 'Giá cơ bản');
  if (!basePriceRes.ok) return { status: 400 as const, error: basePriceRes.error };
  const originalPriceRes = body.original_price === undefined ? { ok: true as const, value: existing?.original_price ?? null } : parseNullableNonNegativeInt(body.original_price, 'Giá gốc');
  if (!originalPriceRes.ok) return { status: 400 as const, error: originalPriceRes.error };
  const sortOrderRes = body.sort_order === undefined ? { ok: true as const, value: existing?.sort_order ?? 0 } : parseNonNegativeInt(body.sort_order, 'Thứ tự hiển thị');
  if (!sortOrderRes.ok) return { status: 400 as const, error: sortOrderRes.error };

  const images = Array.isArray(body.images) ? body.images : undefined;
  const specs = Array.isArray(body.specs) ? body.specs : undefined;
  const variants = Array.isArray(body.variants) ? body.variants : undefined;

  if (images !== undefined) {
    for (const img of images) if (!img.r2_key || !img.url || !isValidR2ImageRef(env, String(img.r2_key), String(img.url))) return { status: 400 as const, error: 'Đường dẫn ảnh sản phẩm không hợp lệ.' };
  }
  if (variants !== undefined) {
    for (const v of variants) {
      if (!String(v.name ?? '').trim()) return { status: 400 as const, error: 'Tên biến thể không được để trống.' };
      const vp = parseNonNegativeInt(v.price, `Giá biến thể "${String(v.name).trim()}"`);
      if (!vp.ok) return { status: 400 as const, error: vp.error };
      const vop = parseNullableNonNegativeInt(v.original_price, `Giá gốc biến thể "${String(v.name).trim()}"`);
      if (!vop.ok) return { status: 400 as const, error: vop.error };
      if ((v.r2_key && !v.image_url) || (!v.r2_key && v.image_url)) return { status: 400 as const, error: `Ảnh biến thể "${String(v.name).trim()}" không hợp lệ.` };
      if (v.r2_key && v.image_url && !isValidR2ImageRef(env, String(v.r2_key), String(v.image_url))) return { status: 400 as const, error: `Đường dẫn ảnh biến thể "${String(v.name).trim()}" không hợp lệ.` };
    }
  }
  if (!isCreate && images !== undefined) {
    const existingImgs = await env.DB.prepare(`SELECT r2_key FROM product_images WHERE product_id = ?`).bind(id).all<{ r2_key: string }>();
    const keptKeys = new Set(images.map((i) => i.r2_key));
    const removedKeys = existingImgs.results.map((i) => i.r2_key).filter((k) => !keptKeys.has(k));
    if (removedKeys.length > 0) {
      const effectiveKeys = variants !== undefined ? variants.map((v) => v.r2_key).filter((k): k is string => Boolean(k)) : (await env.DB.prepare(`SELECT r2_key FROM product_variants WHERE product_id = ? AND r2_key IS NOT NULL`).bind(id).all<{ r2_key: string }>()).results.map((r) => r.r2_key);
      const usedRemoved = effectiveKeys.filter((k) => removedKeys.includes(k));
      if (usedRemoved.length > 0) return { status: 409 as const, error: `Ảnh đang được ${usedRemoved.length} biến thể dùng` };
    }
  }

  const description = String(body.description ?? existing?.description ?? '');
  const status: ProductStatus = isProductStatus(body.status) ? body.status : (existing?.status ?? 'active');
  const updatedAt = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [
    isCreate
      ? env.DB.prepare(`INSERT INTO products (id, slug, name, category_id, base_price, original_price, description, status, sort_order, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, slug, name, categoryId, basePriceRes.value, originalPriceRes.value, description, status, sortOrderRes.value, updatedAt)
      : env.DB.prepare(`UPDATE products SET slug = ?, name = ?, category_id = ?, base_price = ?, original_price = ?, description = ?, status = ?, sort_order = ?, updated_at = ? WHERE id = ?`).bind(slug, name, categoryId, basePriceRes.value, originalPriceRes.value, description, status, sortOrderRes.value, updatedAt, id),
  ];
  if (images !== undefined) {
    stmts.push(env.DB.prepare(`DELETE FROM product_images WHERE product_id = ?`).bind(id));
    images.forEach((img, idx) => stmts.push(env.DB.prepare(`INSERT INTO product_images (id, product_id, r2_key, url, sort_order) VALUES (?, ?, ?, ?, ?)`).bind(img.id || crypto.randomUUID(), id, String(img.r2_key), String(img.url), img.sort_order ?? idx)));
  }
  if (specs !== undefined) {
    stmts.push(env.DB.prepare(`DELETE FROM product_specs WHERE product_id = ?`).bind(id));
    specs.forEach((s, idx) => { const l = String(s.label ?? '').trim(), v = String(s.value ?? '').trim(); if (l || v) stmts.push(env.DB.prepare(`INSERT INTO product_specs (id, product_id, label, value, sort_order) VALUES (?, ?, ?, ?, ?)`).bind(s.id || crypto.randomUUID(), id, l, v, s.sort_order ?? idx)); });
  }
  if (variants !== undefined) {
    stmts.push(env.DB.prepare(`DELETE FROM product_variants WHERE product_id = ?`).bind(id));
    variants.forEach((v, idx) => {
      const vp = parseNonNegativeInt(v.price, 'Giá biến thể'), vop = parseNullableNonNegativeInt(v.original_price, 'Giá gốc biến thể');
      stmts.push(env.DB.prepare(`INSERT INTO product_variants (id, product_id, name, price, original_price, r2_key, image_url, status, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(v.id || crypto.randomUUID(), id, String(v.name).trim(), vp.ok ? vp.value : 0, vop.ok ? vop.value : null, v.r2_key || null, v.image_url || null, isVariantStatus(v.status) ? v.status : 'active', v.sort_order ?? idx));
    });
  }
  stmts.push(bumpDraftRevisionStmt(env));
  try { await env.DB.batch(stmts); } catch (err) { if ((err instanceof Error ? err.message : '').includes('UNIQUE')) return { status: 409 as const, error: `Slug "${slug}" đã tồn tại.` }; throw err; }
  const [saved] = await loadProductsFull(env, id);
  return { status: (isCreate ? 201 : 200) as 201 | 200, product: saved };
}

app.post('/api/admin/products', async (c) => {
  let body: ProductWriteInput;
  try { body = await c.req.json(); } catch { return c.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400); }
  const r = await writeProductTransaction(c.env, crypto.randomUUID(), body, true);
  return 'error' in r ? c.json({ error: r.error }, r.status) : c.json({ product: r.product }, r.status);
});

app.put('/api/admin/products/:id', async (c) => {
  let body: ProductWriteInput;
  try { body = await c.req.json(); } catch { return c.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400); }
  const r = await writeProductTransaction(c.env, c.req.param('id'), body, false);
  return 'error' in r ? c.json({ error: r.error }, r.status) : c.json({ product: r.product }, r.status);
});

app.delete('/api/admin/products/:id', async (c) => {
  const id = c.req.param('id');
  if (!(await c.env.DB.prepare(`SELECT id FROM products WHERE id = ?`).bind(id).first())) return c.json({ error: 'Không tìm thấy sản phẩm.' }, 404);
  await c.env.DB.batch([c.env.DB.prepare(`DELETE FROM products WHERE id = ?`).bind(id), bumpDraftRevisionStmt(c.env)]);
  return c.json({ deleted: true });
});

app.post('/api/admin/uploads', async (c) => {
  const logger = createLogger(c.env.LOG_LEVEL);
  let formData: FormData;
  try { formData = await c.req.formData(); } catch { return c.json({ error: 'Dữ liệu ảnh tải lên không hợp lệ.' }, 400); }
  const file = formData.get('file');
  if (!(file instanceof File)) return c.json({ error: 'Thiếu tệp ảnh tải lên.' }, 400);
  try { const uploaded = await uploadImageToR2(c.env, file); logger.info('image_uploaded', { r2Key: uploaded.r2Key, size: uploaded.size }); return c.json(uploaded, 201); }
  catch (err) {
    if (err instanceof UploadError) return c.json({ error: err.message }, err.status);
    logger.error('image_upload_failed', { error: err instanceof Error ? err.message : String(err) });
    return c.json({ error: 'Lỗi tải ảnh lên máy chủ.' }, 500);
  }
});

app.get('/api/admin/publish-status', async (c) => c.json(await getPublishStatus(c.env)));
app.post('/api/admin/publish', async (c) => {
  const result = await executePublish(c.env, createLogger(c.env.LOG_LEVEL));
  if (result.retryAfterSec) c.header('Retry-After', String(result.retryAfterSec));
  return c.json(result.body, result.status);
});
app.post('/api/admin/retry-deploy', async (c) => {
  const result = await retryDeployHook(c.env, createLogger(c.env.LOG_LEVEL));
  if (result.retryAfterSec) c.header('Retry-After', String(result.retryAfterSec));
  return c.json(result.body, result.status);
});

app.all('*', async (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
