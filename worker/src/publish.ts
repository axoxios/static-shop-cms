import type { Logger } from './logger';
import type {
  CategoryRecord,
  DeployStatus,
  Env,
  ProductImageRecord,
  ProductRecord,
  ProductSpecRecord,
  ProductVariantRecord,
  RawCatalogSnapshot,
} from './types';

const PUBLISH_COOLDOWN_MS = 30_000;
const MAX_SNAPSHOT_BYTES = 2 * 1024 * 1024; // D1 row safety limit (< 2 MB)
const DEPLOY_HOOK_TIMEOUT_MS = 10_000;

export interface PublishStatusPayload {
  draftRevision: number;
  publishedRevision: number;
  hasUnpublishedChanges: boolean;
  publishedAt: string | null;
  deployStatus: DeployStatus;
  deployError: string | null;
  deployTriggeredAt: string | null;
  retryAvailableAt: number;
  productsWithoutImages: Array<{ id: string; name: string }>;
}

function sanitizeDeployError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  // Strip any accidental URLs so the Deploy Hook URL is never persisted or leaked
  return raw.replace(/https?:\/\/\S+/gi, '[đã ẩn liên kết]').slice(0, 300);
}

export async function getPublishStatus(env: Env): Promise<PublishStatusPayload> {
  const [metaRows, snapshotRow, missingImgRows] = await Promise.all([
    env.DB.prepare(`SELECT key, value FROM meta WHERE key IN ('draft_revision', 'last_publish_attempt_at')`).all<{
      key: string;
      value: string;
    }>(),
    env.DB.prepare(
      `SELECT published_revision, published_at, deploy_status, deploy_error, deploy_triggered_at
       FROM publish_snapshots WHERE id = 'current'`,
    ).first<{
      published_revision: number;
      published_at: string;
      deploy_status: DeployStatus;
      deploy_error: string | null;
      deploy_triggered_at: string | null;
    }>(),
    env.DB.prepare(
      `SELECT p.id, p.name
       FROM products p
       WHERE p.status != 'hidden'
         AND NOT EXISTS (SELECT 1 FROM product_images pi WHERE pi.product_id = p.id)
       ORDER BY p.sort_order ASC, p.name ASC`,
    ).all<{ id: string; name: string }>(),
  ]);

  const meta = new Map(metaRows.results.map((r) => [r.key, r.value]));
  const draftRevision = Number(meta.get('draft_revision') ?? '0');
  const lastAttempt = Number(meta.get('last_publish_attempt_at') ?? '0');
  const publishedRevision = snapshotRow?.published_revision ?? 0;

  return {
    draftRevision,
    publishedRevision,
    hasUnpublishedChanges: draftRevision > publishedRevision || !snapshotRow,
    publishedAt: snapshotRow?.published_at ?? null,
    deployStatus: snapshotRow?.deploy_status ?? 'idle',
    deployError: snapshotRow?.deploy_error ?? null,
    deployTriggeredAt: snapshotRow?.deploy_triggered_at ?? null,
    retryAvailableAt: lastAttempt > 0 ? lastAttempt + PUBLISH_COOLDOWN_MS : 0,
    productsWithoutImages: missingImgRows.results,
  };
}

async function buildRawSnapshot(env: Env): Promise<{
  snapshot: RawCatalogSnapshot;
  payloadJson: string;
  draftRevision: number;
  warnings: Array<{ id: string; name: string }>;
}> {
  const [metaRev, cats, prods, imgs, specs, vars] = await Promise.all([
    env.DB.prepare(`SELECT value FROM meta WHERE key = 'draft_revision'`).first<{ value: string }>(),
    env.DB.prepare(
      `SELECT id, name, slug, sort_order, created_at FROM categories ORDER BY sort_order ASC, name ASC`,
    ).all<CategoryRecord>(),
    env.DB.prepare(
      `SELECT id, slug, name, category_id, base_price, original_price, description, status, sort_order, updated_at
       FROM products
       WHERE status != 'hidden'
       ORDER BY sort_order ASC, updated_at DESC`,
    ).all<ProductRecord>(),
    env.DB.prepare(
      `SELECT pi.id, pi.product_id, pi.r2_key, pi.url, pi.sort_order
       FROM product_images pi
       INNER JOIN products p ON p.id = pi.product_id
       WHERE p.status != 'hidden'
       ORDER BY pi.sort_order ASC`,
    ).all<ProductImageRecord>(),
    env.DB.prepare(
      `SELECT ps.id, ps.product_id, ps.label, ps.value, ps.sort_order
       FROM product_specs ps
       INNER JOIN products p ON p.id = ps.product_id
       WHERE p.status != 'hidden'
       ORDER BY ps.sort_order ASC`,
    ).all<ProductSpecRecord>(),
    env.DB.prepare(
      `SELECT pv.id, pv.product_id, pv.name, pv.price, pv.original_price, pv.r2_key, pv.image_url, pv.status, pv.sort_order
       FROM product_variants pv
       INNER JOIN products p ON p.id = pv.product_id
       WHERE p.status != 'hidden'
       ORDER BY pv.sort_order ASC`,
    ).all<ProductVariantRecord>(),
  ]);

  const imgsByProd = new Map<string, ProductImageRecord[]>();
  for (const img of imgs.results) {
    const list = imgsByProd.get(img.product_id) ?? [];
    list.push(img);
    imgsByProd.set(img.product_id, list);
  }

  const specsByProd = new Map<string, ProductSpecRecord[]>();
  for (const spec of specs.results) {
    const list = specsByProd.get(spec.product_id) ?? [];
    list.push(spec);
    specsByProd.set(spec.product_id, list);
  }

  const varsByProd = new Map<string, ProductVariantRecord[]>();
  for (const v of vars.results) {
    const list = varsByProd.get(v.product_id) ?? [];
    list.push(v);
    varsByProd.set(v.product_id, list);
  }

  const warnings: Array<{ id: string; name: string }> = [];

  const snapshot: RawCatalogSnapshot = {
    version: 1,
    generated_at: new Date().toISOString(),
    categories: cats.results.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      sort_order: c.sort_order,
    })),
    products: prods.results.map((p) => {
      const pImgs = imgsByProd.get(p.id) ?? [];
      if (pImgs.length === 0) {
        warnings.push({ id: p.id, name: p.name });
      }
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        category_id: p.category_id,
        base_price: p.base_price,
        original_price: p.original_price,
        description: p.description,
        status: p.status as 'active' | 'out_of_stock',
        sort_order: p.sort_order,
        updated_at: p.updated_at,
        images: pImgs.map((i) => ({
          id: i.id,
          r2_key: i.r2_key,
          url: i.url,
          sort_order: i.sort_order,
        })),
        specs: (specsByProd.get(p.id) ?? []).map((s) => ({
          label: s.label,
          value: s.value,
          sort_order: s.sort_order,
        })),
        variants: (varsByProd.get(p.id) ?? []).map((v) => ({
          id: v.id,
          name: v.name,
          price: v.price,
          original_price: v.original_price,
          r2_key: v.r2_key,
          image_url: v.image_url,
          status: v.status,
          sort_order: v.sort_order,
        })),
      };
    }),
  };

  return {
    snapshot,
    payloadJson: JSON.stringify(snapshot),
    draftRevision: Number(metaRev?.value ?? '0'),
    warnings,
  };
}

async function triggerPagesDeployHook(
  env: Env,
  logger: Logger,
): Promise<{ ok: true; triggeredAt: string } | { ok: false; error: string }> {
  const hookUrl = env.PAGES_DEPLOY_HOOK_URL?.trim();
  if (!hookUrl) {
    return { ok: false, error: 'Chưa cấu hình đường dẫn cập nhật website.' };
  }

  try {
    const res = await fetch(hookUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(DEPLOY_HOOK_TIMEOUT_MS),
    });
    if (!res.ok) {
      logger.warn('deploy_hook_http_error', { status: res.status });
      return { ok: false, error: `Lệnh cập nhật website trả về lỗi HTTP ${res.status}.` };
    }
    const triggeredAt = new Date().toISOString();
    logger.info('deploy_hook_triggered', { status: res.status });
    return { ok: true, triggeredAt };
  } catch (err) {
    const sanitized = sanitizeDeployError(err);
    logger.error('deploy_hook_exception', { error: sanitized });
    return { ok: false, error: `Không thể gửi lệnh cập nhật website: ${sanitized}` };
  }
}

/**
 * Atomic conditional SQL cooldown reservation so concurrent calls cannot bypass 30s lockout.
 */
async function reservePublishCooldownAtomic(
  env: Env,
): Promise<{ ok: true; retryAvailableAt: number } | { ok: false; retryAfterSec: number; retryAvailableAt: number }> {
  const now = Date.now();
  const threshold = now - PUBLISH_COOLDOWN_MS;

  await env.DB.prepare(`INSERT OR IGNORE INTO meta (key, value) VALUES ('last_publish_attempt_at', '0')`).run();
  const updateRes = await env.DB.prepare(
    `UPDATE meta SET value = ? WHERE key = 'last_publish_attempt_at' AND CAST(value AS INTEGER) <= ?`,
  )
    .bind(String(now), threshold)
    .run();

  if ((updateRes.meta?.changes ?? 0) === 0) {
    const row = await env.DB.prepare(`SELECT value FROM meta WHERE key = 'last_publish_attempt_at'`).first<{
      value: string;
    }>();
    const lastAttempt = Number(row?.value ?? '0');
    const retryAvailableAt = lastAttempt + PUBLISH_COOLDOWN_MS;
    const retryAfterSec = Math.max(1, Math.ceil((retryAvailableAt - now) / 1000));
    return { ok: false, retryAfterSec, retryAvailableAt };
  }

  return { ok: true, retryAvailableAt: now + PUBLISH_COOLDOWN_MS };
}

/**
 * Publish flow (see DECISIONS.md):
 * 1. Build raw snapshot JSON and verify < 2 MB (before reserving cooldown).
 * 2. Atomically enforce 30s cooldown.
 * 3. Persist snapshot to D1 FIRST (never rolled back on hook failure).
 * 4. Trigger Cloudflare Pages Deploy Hook.
 * 5. Never delete R2 objects.
 */
export async function executePublish(env: Env, logger: Logger) {
  const { payloadJson, draftRevision, warnings, snapshot } = await buildRawSnapshot(env);
  const byteLength = new TextEncoder().encode(payloadJson).byteLength;
  if (byteLength >= MAX_SNAPSHOT_BYTES) {
    logger.error('snapshot_too_large', { byteLength });
    return {
      status: 400 as const,
      retryAfterSec: undefined,
      body: { error: `Dữ liệu xuất bản vượt quá giới hạn 2 MB (${byteLength} bytes).` },
    };
  }

  const cooldown = await reservePublishCooldownAtomic(env);
  if (!cooldown.ok) {
    return {
      status: 429 as const,
      retryAfterSec: cooldown.retryAfterSec,
      body: {
        error: `Vui lòng chờ ${cooldown.retryAfterSec} giây trước khi xuất bản lại.`,
        retryAfterSec: cooldown.retryAfterSec,
        retryAvailableAt: cooldown.retryAvailableAt,
      },
    };
  }

  const publishedAt = new Date().toISOString();

  // Save snapshot FIRST (no rollback if Deploy Hook fails)
  await env.DB.prepare(
    `INSERT OR REPLACE INTO publish_snapshots
      (id, payload_json, published_revision, published_at, deploy_status, deploy_error, deploy_triggered_at)
     VALUES ('current', ?, ?, ?, 'idle', NULL, NULL)`,
  )
    .bind(payloadJson, draftRevision, publishedAt)
    .run();

  logger.info('snapshot_saved', {
    draftRevision,
    productCount: snapshot.products.length,
    categoryCount: snapshot.categories.length,
    byteLength,
    missingImageCount: warnings.length,
  });

  // Trigger Deploy Hook AFTER snapshot is safely committed
  const hookResult = await triggerPagesDeployHook(env, logger);

  if (hookResult.ok) {
    await env.DB.prepare(
      `UPDATE publish_snapshots
       SET deploy_status = 'triggered', deploy_error = NULL, deploy_triggered_at = ?
       WHERE id = 'current'`,
    )
      .bind(hookResult.triggeredAt)
      .run();

    return {
      status: 200 as const,
      retryAfterSec: undefined,
      body: {
        snapshotSaved: true,
        deployTriggered: true,
        deployStatus: 'triggered' as DeployStatus,
        deployError: null,
        publishedAt,
        publishedRevision: draftRevision,
        retryAvailableAt: cooldown.retryAvailableAt,
        warnings,
      },
    };
  }

  await env.DB.prepare(
    `UPDATE publish_snapshots
     SET deploy_status = 'failed', deploy_error = ?
     WHERE id = 'current'`,
  )
    .bind(hookResult.error)
    .run();

  return {
    status: 200 as const,
    retryAfterSec: undefined,
    body: {
      snapshotSaved: true,
      deployTriggered: false,
      deployStatus: 'failed' as DeployStatus,
      deployError: hookResult.error,
      publishedAt,
      publishedRevision: draftRevision,
      retryAvailableAt: cooldown.retryAvailableAt,
      warnings,
    },
  };
}

/**
 * Re-trigger Deploy Hook for the already-saved snapshot without modifying snapshot data.
 */
export async function retryDeployHook(env: Env, logger: Logger) {
  const snapshotRow = await env.DB.prepare(
    `SELECT published_revision, published_at FROM publish_snapshots WHERE id = 'current'`,
  ).first<{ published_revision: number; published_at: string }>();

  if (!snapshotRow) {
    return {
      status: 400 as const,
      retryAfterSec: undefined,
      body: { error: 'Chưa có bản xuất bản nào để chạy lại.' },
    };
  }

  const cooldown = await reservePublishCooldownAtomic(env);
  if (!cooldown.ok) {
    return {
      status: 429 as const,
      retryAfterSec: cooldown.retryAfterSec,
      body: {
        error: `Vui lòng chờ ${cooldown.retryAfterSec} giây trước khi thử lại.`,
        retryAfterSec: cooldown.retryAfterSec,
        retryAvailableAt: cooldown.retryAvailableAt,
      },
    };
  }

  const hookResult = await triggerPagesDeployHook(env, logger);

  if (hookResult.ok) {
    await env.DB.prepare(
      `UPDATE publish_snapshots
       SET deploy_status = 'triggered', deploy_error = NULL, deploy_triggered_at = ?
       WHERE id = 'current'`,
    )
      .bind(hookResult.triggeredAt)
      .run();

    return {
      status: 200 as const,
      retryAfterSec: undefined,
      body: {
        deployTriggered: true,
        deployStatus: 'triggered' as DeployStatus,
        deployError: null,
        deployTriggeredAt: hookResult.triggeredAt,
        retryAvailableAt: cooldown.retryAvailableAt,
      },
    };
  }

  await env.DB.prepare(
    `UPDATE publish_snapshots
     SET deploy_status = 'failed', deploy_error = ?
     WHERE id = 'current'`,
  )
    .bind(hookResult.error)
    .run();

  return {
    status: 200 as const,
    retryAfterSec: undefined,
    body: {
      deployTriggered: false,
      deployStatus: 'failed' as DeployStatus,
      deployError: hookResult.error,
      retryAvailableAt: cooldown.retryAvailableAt,
    },
  };
}
