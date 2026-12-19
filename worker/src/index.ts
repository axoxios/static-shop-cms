import { Hono } from 'hono';
import {
  clearSessionCookie,
  constantTimeEqual,
  getAuthConfigError,
  isAuthenticatedRequest,
  isValidAdminOrigin,
  setSessionCookie,
  signSessionJwt,
  verifyTotpCode,
} from './auth';
import { createLogger } from './logger';
import { executePublish, getPublishStatus, retryDeployHook } from './publish';
import type {
  CategoryRecord,
  Env,
  ProductFull,
  ProductImageRecord,
  ProductRecord,
  ProductSpecRecord,
  ProductStatus,
  ProductVariantRecord,
  VariantStatus,
} from './types';
import { UploadError, uploadImageToR2 } from './upload';

const app = new Hono<{ Bindings: Env }>();

function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseNonNegativeInt(
  value: unknown,
  fieldName: string,
): { ok: true; value: number } | { ok: false; error: string } {
  const n = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(n) || n < 0) {
    return { ok: false, error: `${fieldName} phải là số không âm hợp lệ.` };
  }
  return { ok: true, value: Math.round(n) };
}

function parseNullableNonNegativeInt(
  value: unknown,
  fieldName: string,
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (value === null || value === undefined || value === '') {
    return { ok: true, value: null };
  }
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) {
    return { ok: false, error: `${fieldName} phải là số không âm hợp lệ.` };
  }
  return { ok: true, value: Math.round(n) };
}

function isValidR2ImageRef(env: Env, r2Key: string, url: string): boolean {
  if (!r2Key.startsWith('products/')) return false;
  const baseUrl = (env.R2_PUBLIC_URL ?? '').trim().replace(/\/+$/g, '');
  if (baseUrl) {
    return url.startsWith(`${baseUrl}/`);
  }
  return url.startsWith('https://') || url.startsWith('http://');
}

function isProductStatus(value: unknown): value is ProductStatus {
  return value === 'active' || value === 'out_of_stock' || value === 'hidden';
}

function isVariantStatus(value: unknown): value is VariantStatus {
  return value === 'active' || value === 'out_of_stock';
}

async function bumpDraftRevisionStmt(env: Env): Promise<D1PreparedStatement> {
  return env.DB.prepare(
    `INSERT INTO meta (key, value) VALUES ('draft_revision', '1')
     ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)`,
  );
}

async function loadProductsFull(env: Env, singleId?: string): Promise<ProductFull[]> {
  const prodQuery = singleId
    ? env.DB.prepare(`SELECT * FROM products WHERE id = ?`).bind(singleId)
    : env.DB.prepare(`SELECT * FROM products ORDER BY sort_order ASC, updated_at DESC`);

  const prodRes = await prodQuery.all<ProductRecord>();
  if (prodRes.results.length === 0) return [];

  const [imgs, specs, vars] = await Promise.all([
    singleId
      ? env.DB.prepare(`SELECT * FROM product_images WHERE product_id = ? ORDER BY sort_order ASC`)
          .bind(singleId)
          .all<ProductImageRecord>()
      : env.DB.prepare(`SELECT * FROM product_images ORDER BY sort_order ASC`).all<ProductImageRecord>(),
    singleId
      ? env.DB.prepare(`SELECT * FROM product_specs WHERE product_id = ? ORDER BY sort_order ASC`)
          .bind(singleId)
          .all<ProductSpecRecord>()
      : env.DB.prepare(`SELECT * FROM product_specs ORDER BY sort_order ASC`).all<ProductSpecRecord>(),
    singleId
      ? env.DB.prepare(`SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort_order ASC`)
          .bind(singleId)
          .all<ProductVariantRecord>()
      : env.DB.prepare(`SELECT * FROM product_variants ORDER BY sort_order ASC`).all<ProductVariantRecord>(),
  ]);

  const imgsByProd = new Map<string, ProductImageRecord[]>();
  for (const row of imgs.results) {
    const arr = imgsByProd.get(row.product_id) ?? [];
    arr.push(row);
    imgsByProd.set(row.product_id, arr);
  }
  const specsByProd = new Map<string, ProductSpecRecord[]>();
  for (const row of specs.results) {
    const arr = specsByProd.get(row.product_id) ?? [];
    arr.push(row);
    specsByProd.set(row.product_id, arr);
  }
  const varsByProd = new Map<string, ProductVariantRecord[]>();
  for (const row of vars.results) {
    const arr = varsByProd.get(row.product_id) ?? [];
    arr.push(row);
    varsByProd.set(row.product_id, arr);
  }

  return prodRes.results.map((p) => ({
    ...p,
    images: imgsByProd.get(p.id) ?? [],
    specs: specsByProd.get(p.id) ?? [],
    variants: varsByProd.get(p.id) ?? [],
  }));
}

// Global error handler for structured JSON logging
app.onError((err, c) => {
  const logger = createLogger(c.env.LOG_LEVEL);
  logger.error('unhandled_error', {
    path: c.req.path,
    method: c.req.method,
    error: err instanceof Error ? err.message : String(err),
  });
  return c.json({ error: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại.' }, 500);
});

// Security headers for API responses
app.use('/api/*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Cache-Control', 'no-store');
});

// Root redirects to /admin/
app.get('/', (c) => c.redirect('/admin/', 302));
app.get('/admin', (c) => c.redirect('/admin/', 302));

// Health check
app.get('/api/health', (c) => c.json({ ok: true, service: 'static-shop-cms-worker' }));

// ---------- Build API (Cloudflare Pages) ----------
app.get('/api/build/catalog', async (c) => {
  const logger = createLogger(c.env.LOG_LEVEL);
  const expectedKey = c.env.BUILD_API_KEY?.trim() ?? '';
  const providedKey = c.req.header('x-api-key')?.trim() ?? '';

  if (!expectedKey) {
    logger.error('build_api_key_missing');
    return c.json({ error: 'BUILD_API_KEY chưa được cấu hình.' }, 503);
  }
  if (!providedKey || !constantTimeEqual(providedKey, expectedKey)) {
    logger.warn('build_api_unauthorized');
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const row = await c.env.DB.prepare(`SELECT payload_json FROM publish_snapshots WHERE id = 'current'`).first<{
    payload_json: string;
  }>();

  if (!row) {
    return c.json({
      version: 1,
      generated_at: new Date().toISOString(),
      categories: [],
      products: [],
    });
  }

  return c.body(row.payload_json, 200, { 'Content-Type': 'application/json; charset=utf-8' });
});

// ---------- Auth API ----------
app.get('/api/auth/status', async (c) => {
  const configError = getAuthConfigError(c.env);
  if (configError) {
    return c.json({ authConfigured: false, authenticated: false, error: configError }, 503);
  }
  const authenticated = await isAuthenticatedRequest(c);
  return c.json({ authConfigured: true, authenticated });
});

app.post('/api/auth/login', async (c) => {
  const logger = createLogger(c.env.LOG_LEVEL);
  const configError = getAuthConfigError(c.env);
  if (configError) {
    logger.error('auth_misconfigured', { reason: configError });
    return c.json({ error: configError }, 503);
  }

  if (!isValidAdminOrigin(c)) {
    logger.warn('csrf_origin_rejected', {
      path: c.req.path,
      origin: c.req.header('origin') ?? '(missing)',
    });
    return c.json({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  }

  let body: { code?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400);
  }

  const result = await verifyTotpCode(c.env, String(body.code ?? ''));
  if (!result.ok) {
    logger.warn('auth_login_failed', { status: result.status });
    return c.json({ error: result.error }, result.status);
  }

  const token = await signSessionJwt(c.env.JWT_SECRET!.trim());
  setSessionCookie(c, token);
  logger.info('auth_login_success', { secretIndex: result.secretIndex });
  return c.json({ authenticated: true });
});

app.post('/api/auth/logout', (c) => {
  const logger = createLogger(c.env.LOG_LEVEL);
  if (!isValidAdminOrigin(c)) {
    logger.warn('csrf_origin_rejected', {
      path: c.req.path,
      origin: c.req.header('origin') ?? '(missing)',
    });
    return c.json({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  }
  clearSessionCookie(c);
  return c.json({ authenticated: false });
});

// ---------- Admin API Middleware (fail-closed + JWT + CSRF Origin) ----------
app.use('/api/admin/*', async (c, next) => {
  const logger = createLogger(c.env.LOG_LEVEL);
  const configError = getAuthConfigError(c.env);
  if (configError) {
    logger.error('admin_api_fail_closed', { path: c.req.path });
    return c.json({ error: configError }, 503);
  }

  const authenticated = await isAuthenticatedRequest(c);
  if (!authenticated) {
    return c.json({ error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' }, 401);
  }

  const method = c.req.method.toUpperCase();
  if (method === 'POST' || method === 'PUT' || method === 'DELETE') {
    if (!isValidAdminOrigin(c)) {
      logger.warn('csrf_origin_rejected', {
        path: c.req.path,
        origin: c.req.header('origin') ?? '(missing)',
      });
      return c.json({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
    }
  }

  await next();
});

// ---------- Categories CRUD ----------
app.get('/api/admin/categories', async (c) => {
  const res = await c.env.DB.prepare(
    `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
     FROM categories c
     ORDER BY c.sort_order ASC, c.name ASC`,
  ).all<CategoryRecord & { product_count: number }>();
  return c.json({ categories: res.results });
});

app.post('/api/admin/categories', async (c) => {
  let body: { name?: string; slug?: string; sort_order?: number };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400);
  }

  const name = String(body.name ?? '').trim();
  if (!name) return c.json({ error: 'Tên danh mục không được để trống.' }, 400);
  const slug = slugify(String(body.slug ?? '') || name);
  if (!slug) return c.json({ error: 'Slug danh mục không hợp lệ.' }, 400);

  const sortOrderRes =
    body.sort_order === undefined
      ? { ok: true as const, value: 0 }
      : parseNonNegativeInt(body.sort_order, 'Thứ tự danh mục');
  if (!sortOrderRes.ok) return c.json({ error: sortOrderRes.error }, 400);

  const id = crypto.randomUUID();

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(`INSERT INTO categories (id, name, slug, sort_order) VALUES (?, ?, ?, ?)`).bind(
        id,
        name,
        slug,
        sortOrderRes.value,
      ),
      await bumpDraftRevisionStmt(c.env),
    ]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      return c.json({ error: `Slug "${slug}" đã tồn tại.` }, 409);
    }
    throw err;
  }

  const created = await c.env.DB.prepare(`SELECT * FROM categories WHERE id = ?`).bind(id).first();
  return c.json({ category: created }, 201);
});

app.put('/api/admin/categories/:id', async (c) => {
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare(`SELECT * FROM categories WHERE id = ?`).bind(id).first<CategoryRecord>();
  if (!existing) return c.json({ error: 'Không tìm thấy danh mục.' }, 404);

  let body: { name?: string; slug?: string; sort_order?: number };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400);
  }

  const name = String(body.name ?? existing.name).trim();
  if (!name) return c.json({ error: 'Tên danh mục không được để trống.' }, 400);
  const slug = slugify(String(body.slug ?? existing.slug));
  if (!slug) return c.json({ error: 'Slug danh mục không hợp lệ.' }, 400);

  const sortOrderRes =
    body.sort_order === undefined
      ? { ok: true as const, value: existing.sort_order }
      : parseNonNegativeInt(body.sort_order, 'Thứ tự danh mục');
  if (!sortOrderRes.ok) return c.json({ error: sortOrderRes.error }, 400);

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(`UPDATE categories SET name = ?, slug = ?, sort_order = ? WHERE id = ?`).bind(
        name,
        slug,
        sortOrderRes.value,
        id,
      ),
      await bumpDraftRevisionStmt(c.env),
    ]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      return c.json({ error: `Slug "${slug}" đã tồn tại.` }, 409);
    }
    throw err;
  }

  const updated = await c.env.DB.prepare(`SELECT * FROM categories WHERE id = ?`).bind(id).first();
  return c.json({ category: updated });
});

app.delete('/api/admin/categories/:id', async (c) => {
  const id = c.req.param('id');
  const countRow = await c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM products WHERE category_id = ?`)
    .bind(id)
    .first<{ cnt: number }>();

  const count = Number(countRow?.cnt ?? 0);
  if (count > 0) {
    return c.json({ error: `Danh mục đang có ${count} sản phẩm` }, 409);
  }

  const existing = await c.env.DB.prepare(`SELECT id FROM categories WHERE id = ?`).bind(id).first();
  if (!existing) return c.json({ error: 'Không tìm thấy danh mục.' }, 404);

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(`DELETE FROM categories WHERE id = ?`).bind(id),
      await bumpDraftRevisionStmt(c.env),
    ]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('FOREIGN KEY')) {
      return c.json({ error: 'Danh mục đang được sản phẩm sử dụng, không thể xóa.' }, 409);
    }
    throw err;
  }

  return c.json({ deleted: true });
});

// ---------- Products CRUD ----------
app.get('/api/admin/products', async (c) => {
  const products = await loadProductsFull(c.env);
  return c.json({ products });
});

app.get('/api/admin/products/:id', async (c) => {
  const products = await loadProductsFull(c.env, c.req.param('id'));
  if (products.length === 0) return c.json({ error: 'Không tìm thấy sản phẩm.' }, 404);
  return c.json({ product: products[0] });
});

interface ProductWriteInput {
  slug?: string;
  name?: string;
  category_id?: string | null;
  base_price?: number;
  original_price?: number | null;
  description?: string;
  status?: ProductStatus;
  sort_order?: number;
  images?: Array<{ id?: string; r2_key: string; url: string; sort_order?: number }>;
  specs?: Array<{ id?: string; label: string; value: string; sort_order?: number }>;
  variants?: Array<{
    id?: string;
    name: string;
    price: number;
    original_price?: number | null;
    r2_key?: string | null;
    image_url?: string | null;
    status?: VariantStatus;
    sort_order?: number;
  }>;
}

async function writeProductTransaction(
  env: Env,
  id: string,
  body: ProductWriteInput,
  isCreate: boolean,
): Promise<{ status: 200 | 201; product: ProductFull } | { status: 400 | 404 | 409; error: string }> {
  const existing = isCreate
    ? null
    : await env.DB.prepare(`SELECT * FROM products WHERE id = ?`).bind(id).first<ProductRecord>();
  if (!isCreate && !existing) {
    return { status: 404, error: 'Không tìm thấy sản phẩm.' };
  }

  const name = String(body.name ?? existing?.name ?? '').trim();
  if (!name) return { status: 400, error: 'Tên sản phẩm không được để trống.' };

  const slug = slugify(String(body.slug ?? existing?.slug ?? '') || name);
  if (!slug) return { status: 400, error: 'Slug sản phẩm không hợp lệ.' };

  const categoryId = body.category_id === undefined ? (existing?.category_id ?? null) : body.category_id || null;

  if (categoryId) {
    const cat = await env.DB.prepare(`SELECT id FROM categories WHERE id = ?`).bind(categoryId).first();
    if (!cat) return { status: 400, error: 'Danh mục không tồn tại.' };
  }

  const basePriceRes =
    body.base_price === undefined
      ? { ok: true as const, value: existing?.base_price ?? 0 }
      : parseNonNegativeInt(body.base_price, 'Giá cơ bản');
  if (!basePriceRes.ok) return { status: 400, error: basePriceRes.error };

  const originalPriceRes =
    body.original_price === undefined
      ? { ok: true as const, value: existing?.original_price ?? null }
      : parseNullableNonNegativeInt(body.original_price, 'Giá gốc');
  if (!originalPriceRes.ok) return { status: 400, error: originalPriceRes.error };

  const sortOrderRes =
    body.sort_order === undefined
      ? { ok: true as const, value: existing?.sort_order ?? 0 }
      : parseNonNegativeInt(body.sort_order, 'Thứ tự hiển thị');
  if (!sortOrderRes.ok) return { status: 400, error: sortOrderRes.error };

  const description = String(body.description ?? existing?.description ?? '');
  const status: ProductStatus = isProductStatus(body.status) ? body.status : (existing?.status ?? 'active');
  const updatedAt = new Date().toISOString();

  const images = Array.isArray(body.images) ? body.images : undefined;
  const specs = Array.isArray(body.specs) ? body.specs : undefined;
  const variants = Array.isArray(body.variants) ? body.variants : undefined;

  // Validate image URLs/keys match R2_PUBLIC_URL & products/ prefix
  if (images !== undefined) {
    for (const img of images) {
      if (!img.r2_key || !img.url || !isValidR2ImageRef(env, String(img.r2_key), String(img.url))) {
        return { status: 400, error: 'Đường dẫn ảnh sản phẩm không hợp lệ.' };
      }
    }
  }

  // Validate variants strictly (no silent coercion to 0₫)
  if (variants !== undefined) {
    for (const v of variants) {
      if (!String(v.name ?? '').trim()) {
        return { status: 400, error: 'Tên biến thể không được để trống.' };
      }
      const vp = parseNonNegativeInt(v.price, `Giá biến thể "${String(v.name).trim()}"`);
      if (!vp.ok) return { status: 400, error: vp.error };
      const vop = parseNullableNonNegativeInt(v.original_price, `Giá gốc biến thể "${String(v.name).trim()}"`);
      if (!vop.ok) return { status: 400, error: vop.error };
      if ((v.r2_key && !v.image_url) || (!v.r2_key && v.image_url)) {
        return { status: 400, error: `Ảnh biến thể "${String(v.name).trim()}" không hợp lệ.` };
      }
      if (v.r2_key && v.image_url && !isValidR2ImageRef(env, String(v.r2_key), String(v.image_url))) {
        return { status: 400, error: `Đường dẫn ảnh biến thể "${String(v.name).trim()}" không hợp lệ.` };
      }
    }
  }

  // Guard: block removing any gallery image still referenced by variants (DECISIONS.md N4)
  if (!isCreate && images !== undefined) {
    const existingImgs = await env.DB.prepare(`SELECT r2_key FROM product_images WHERE product_id = ?`)
      .bind(id)
      .all<{ r2_key: string }>();
    const keptKeys = new Set(images.map((i) => i.r2_key).filter(Boolean));
    const removedKeys = existingImgs.results.map((i) => i.r2_key).filter((k) => !keptKeys.has(k));

    if (removedKeys.length > 0) {
      const effectiveVariantKeys =
        variants !== undefined
          ? variants.map((v) => v.r2_key).filter((k): k is string => Boolean(k))
          : (
              await env.DB.prepare(`SELECT r2_key FROM product_variants WHERE product_id = ? AND r2_key IS NOT NULL`)
                .bind(id)
                .all<{ r2_key: string }>()
            ).results.map((r) => r.r2_key);

      const usedRemoved = effectiveVariantKeys.filter((k) => removedKeys.includes(k));
      if (usedRemoved.length > 0) {
        return {
          status: 409,
          error: `Ảnh đang được ${usedRemoved.length} biến thể dùng`,
        };
      }
    }
  }

  const stmts: D1PreparedStatement[] = [];

  if (isCreate) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO products (id, slug, name, category_id, base_price, original_price, description, status, sort_order, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        id,
        slug,
        name,
        categoryId,
        basePriceRes.value,
        originalPriceRes.value,
        description,
        status,
        sortOrderRes.value,
        updatedAt,
      ),
    );
  } else {
    stmts.push(
      env.DB.prepare(
        `UPDATE products
         SET slug = ?, name = ?, category_id = ?, base_price = ?, original_price = ?, description = ?, status = ?, sort_order = ?, updated_at = ?
         WHERE id = ?`,
      ).bind(
        slug,
        name,
        categoryId,
        basePriceRes.value,
        originalPriceRes.value,
        description,
        status,
        sortOrderRes.value,
        updatedAt,
        id,
      ),
    );
  }

  if (images !== undefined) {
    stmts.push(env.DB.prepare(`DELETE FROM product_images WHERE product_id = ?`).bind(id));
    images.forEach((img, idx) => {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO product_images (id, product_id, r2_key, url, sort_order) VALUES (?, ?, ?, ?, ?)`,
        ).bind(img.id || crypto.randomUUID(), id, String(img.r2_key), String(img.url), img.sort_order ?? idx),
      );
    });
  }

  if (specs !== undefined) {
    stmts.push(env.DB.prepare(`DELETE FROM product_specs WHERE product_id = ?`).bind(id));
    specs.forEach((s, idx) => {
      const label = String(s.label ?? '').trim();
      const value = String(s.value ?? '').trim();
      if (!label && !value) return;
      stmts.push(
        env.DB.prepare(
          `INSERT INTO product_specs (id, product_id, label, value, sort_order) VALUES (?, ?, ?, ?, ?)`,
        ).bind(s.id || crypto.randomUUID(), id, label, value, s.sort_order ?? idx),
      );
    });
  }

  if (variants !== undefined) {
    stmts.push(env.DB.prepare(`DELETE FROM product_variants WHERE product_id = ?`).bind(id));
    variants.forEach((v, idx) => {
      const vName = String(v.name).trim();
      const vp = parseNonNegativeInt(v.price, 'Giá biến thể');
      const vop = parseNullableNonNegativeInt(v.original_price, 'Giá gốc biến thể');
      stmts.push(
        env.DB.prepare(
          `INSERT INTO product_variants
            (id, product_id, name, price, original_price, r2_key, image_url, status, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          v.id || crypto.randomUUID(),
          id,
          vName,
          vp.ok ? vp.value : 0,
          vop.ok ? vop.value : null,
          v.r2_key ? String(v.r2_key) : null,
          v.image_url ? String(v.image_url) : null,
          isVariantStatus(v.status) ? v.status : 'active',
          v.sort_order ?? idx,
        ),
      );
    });
  }

  stmts.push(await bumpDraftRevisionStmt(env));

  try {
    await env.DB.batch(stmts);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      return { status: 409, error: `Slug "${slug}" đã tồn tại.` };
    }
    throw err;
  }

  const [saved] = await loadProductsFull(env, id);
  return { status: isCreate ? 201 : 200, product: saved };
}

app.post('/api/admin/products', async (c) => {
  let body: ProductWriteInput;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400);
  }
  const result = await writeProductTransaction(c.env, crypto.randomUUID(), body, true);
  if ('error' in result) return c.json({ error: result.error }, result.status);
  return c.json({ product: result.product }, result.status);
});

app.put('/api/admin/products/:id', async (c) => {
  let body: ProductWriteInput;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400);
  }
  const result = await writeProductTransaction(c.env, c.req.param('id'), body, false);
  if ('error' in result) return c.json({ error: result.error }, result.status);
  return c.json({ product: result.product }, result.status);
});

app.delete('/api/admin/products/:id', async (c) => {
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare(`SELECT id FROM products WHERE id = ?`).bind(id).first();
  if (!existing) return c.json({ error: 'Không tìm thấy sản phẩm.' }, 404);

  // R2 objects are intentionally never auto-deleted (DECISIONS.md N5)
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM products WHERE id = ?`).bind(id),
    await bumpDraftRevisionStmt(c.env),
  ]);

  return c.json({ deleted: true });
});

// ---------- Uploads ----------
app.post('/api/admin/uploads', async (c) => {
  const logger = createLogger(c.env.LOG_LEVEL);
  let formData: FormData;
  try {
    formData = await c.req.formData();
  } catch {
    return c.json({ error: 'Dữ liệu ảnh tải lên không hợp lệ.' }, 400);
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return c.json({ error: 'Thiếu tệp ảnh tải lên.' }, 400);
  }

  try {
    const uploaded = await uploadImageToR2(c.env, file);
    logger.info('image_uploaded', { r2Key: uploaded.r2Key, size: uploaded.size });
    return c.json(uploaded, 201);
  } catch (err) {
    if (err instanceof UploadError) {
      return c.json({ error: err.message }, err.status);
    }
    logger.error('image_upload_failed', { error: err instanceof Error ? err.message : String(err) });
    return c.json({ error: 'Lỗi tải ảnh lên máy chủ.' }, 500);
  }
});

// ---------- Publish & Retry Deploy ----------
app.get('/api/admin/publish-status', async (c) => {
  const status = await getPublishStatus(c.env);
  return c.json(status);
});

app.post('/api/admin/publish', async (c) => {
  const logger = createLogger(c.env.LOG_LEVEL);
  const result = await executePublish(c.env, logger);
  if (result.retryAfterSec) {
    c.header('Retry-After', String(result.retryAfterSec));
  }
  return c.json(result.body, result.status);
});

app.post('/api/admin/retry-deploy', async (c) => {
  const logger = createLogger(c.env.LOG_LEVEL);
  const result = await retryDeployHook(c.env, logger);
  if (result.retryAfterSec) {
    c.header('Retry-After', String(result.retryAfterSec));
  }
  return c.json(result.body, result.status);
});

// Fallback to Cloudflare Static Assets (serves /admin/* including vendored Alpine.js)
app.all('*', async (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
