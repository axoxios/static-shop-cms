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
  productsWithoutImages: Array<{ id: string; name: string }>;
}

function sanitizeDeployError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  // Strip any accidental URLs so the Deploy Hook URL is never persisted or leaked
  return raw.replace(/https?:\/\/\S+/gi, '[redacted-url]').slice(0, 300);
}

export async function getPublishStatus(env: Env): Promise<PublishStatusPayload> {
  const [metaRow, snapshotRow, missingImgRows] = await Promise.all([
    env.DB.prepare(`SELECT value FROM meta WHERE key = 'draft_revision'`).first<{ value: string }>(),
    env.DB.prepare(
      `SELECT published_revision, published_at, deploy_status, deploy_error, deploy_triggered_at
       FROM publish_snapshots WHERE id = 'current'`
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
       ORDER BY p.sort_order ASC, p.name ASC`
    ).all<{ id: string; name: string }>(),
  ]);

  const draftRevision = Number(metaRow?.value ?? '0');
  const publishedRevision = snapshotRow?.published_revision ?? 0;

  return {
    draftRevision,
    publishedRevision,
    hasUnpublishedChanges: draftRevision > publishedRevision || !snapshotRow,
    publishedAt: snapshotRow?.published_at ?? null,
    deployStatus: snapshotRow?.deploy_status ?? 'idle',
    deployError: snapshotRow?.deploy_error ?? null,
    deployTriggeredAt: snapshotRow?.deploy_triggered_at ?? null,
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
    env.DB.prepare(`SELECT id, name, slug, sort_order, created_at FROM categories ORDER BY sort_order ASC, name ASC`).all<CategoryRecord>(),
    env.DB.prepare(
      `SELECT id, slug, name, category_id, base_price, original_price, description, status, sort_order, updated_at
       FROM products
       WHERE status != 'hidden'
       ORDER BY sort_order ASC, updated_at DESC`
    ).all<ProductRecord>(),
    env.DB.prepare(`SELECT id, product_id, r2_key, url, sort_order FROM product_images ORDER BY sort_order ASC`).all<ProductImageRecord>(),
    env.DB.prepare(`SELECT id, product_id, label, value, sort_order FROM product_specs ORDER BY sort_order ASC`).all<ProductSpecRecord>(),
    env.DB.prepare(
      `SELECT id, product_id, name, price, original_price, r2_key, image_url, status, sort_order
       FROM product_variants
       ORDER BY sort_order ASC`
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
  logger: Logger
): Promise<{ ok: true; triggeredAt: string } | { ok: false; error: string }> {
  const hookUrl = env.PAGES_DEPLOY_HOOK_URL?.trim();
  if (!hookUrl) {
    return { ok: false, error: 'Chưa cấu hình PAGES_DEPLOY_HOOK_URL.' };
  }

  try {
    const res = await fetch(hookUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(DEPLOY_HOOK_TIMEOUT_MS),
    });
    if (!res.ok) {
      logger.warn('deploy_hook_http_error', { status: res.status });
      return { ok: false, error: `Deploy Hook trả về HTTP ${res.status}.` };
    }
    const triggeredAt = new Date().toISOString();
    logger.info('deploy_hook_triggered', { status: res.status });
    return { ok: true, triggeredAt };
  } catch (err) {
    const sanitized = sanitizeDeployError(err);
    logger.error('deploy_hook_exception', { error: sanitized });
    return { ok: false, error: `Không thể gọi Deploy Hook: ${sanitized}` };
  }
}

async function checkAndReservePublishCooldown(env: Env): Promise<{ ok: true } | { ok: false; retryAfterSec: number }> {
  const now = Date.now();
  const row = await env.DB.prepare(`SELECT value FROM meta WHERE key = 'last_publish_attempt_at'`).first<{
    value: string;
  }>();
  const lastAttempt = Number(row?.value ?? '0');
  const elapsed = now - lastAttempt;
  if (elapsed < PUBLISH_COOLDOWN_MS) {
    return { ok: false, retryAfterSec: Math.ceil((PUBLISH_COOLDOWN_MS - elapsed) / 1000) };
  }
  await env.DB.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('last_publish_attempt_at', ?)`).bind(
    String(now)
  ).run();
  return { ok: true };
}

/**
 * Publish flow (see DECISIONS.md):
 * 1. Enforce 30s cooldown.
 * 2. Build raw snapshot JSON and verify < 2 MB.
 * 3. Persist snapshot to D1 FIRST (never rolled back on hook failure).
 * 4. Trigger Cloudflare Pages Deploy Hook.
 * 5. Never delete R2 objects.
 */
export async function executePublish(env: Env, logger: Logger) {
  const cooldown = await checkAndReservePublishCooldown(env);
  if (!cooldown.ok) {
    return {
      status: 429 as const,
      body: {
        error: `Vui lòng chờ ${cooldown.retryAfterSec} giây trước khi xuất bản lại.`,
        retryAfterSec: cooldown.retryAfterSec,
      },
    };
  }

  const { payloadJson, draftRevision, warnings, snapshot } = await buildRawSnapshot(env);
  const byteLength = new TextEncoder().encode(payloadJson).byteLength;
  if (byteLength >= MAX_SNAPSHOT_BYTES) {
    logger.error('snapshot_too_large', { byteLength });
    return {
      status: 400 as const,
      body: { error: `Dữ liệu snapshot vượt quá giới hạn 2 MB (${byteLength} bytes).` },
    };
  }

  const publishedAt = new Date().toISOString();

  // Save snapshot FIRST (no rollback if Deploy Hook fails)
  await env.DB.prepare(
    `INSERT OR REPLACE INTO publish_snapshots
      (id, payload_json, published_revision, published_at, deploy_status, deploy_error, deploy_triggered_at)
     VALUES ('current', ?, ?, ?, 'idle', NULL, NULL)`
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
       WHERE id = 'current'`
    )
      .bind(hookResult.triggeredAt)
      .run();

    return {
      status: 200 as const,
      body: {
        snapshotSaved: true,
        deployTriggered: true,
        deployStatus: 'triggered' as DeployStatus,
        deployError: null,
        publishedAt,
        publishedRevision: draftRevision,
        warnings,
      },
    };
  }

  await env.DB.prepare(
    `UPDATE publish_snapshots
     SET deploy_status = 'failed', deploy_error = ?
     WHERE id = 'current'`
  )
    .bind(hookResult.error)
    .run();

  return {
    status: 200 as const,
    body: {
      snapshotSaved: true,
      deployTriggered: false,
      deployStatus: 'failed' as DeployStatus,
      deployError: hookResult.error,
      publishedAt,
      publishedRevision: draftRevision,
      warnings,
    },
  };
}

/**
 * Re-trigger Deploy Hook for the already-saved snapshot without modifying snapshot data.
 */
export async function retryDeployHook(env: Env, logger: Logger) {
  const snapshotRow = await env.DB.prepare(
    `SELECT published_revision, published_at FROM publish_snapshots WHERE id = 'current'`
  ).first<{ published_revision: number; published_at: string }>();

  if (!snapshotRow) {
    return {
      status: 400 as const,
      body: { error: 'Chưa có snapshot nào để chạy lại build.' },
    };
  }

  const cooldown = await checkAndReservePublishCooldown(env);
  if (!cooldown.ok) {
    return {
      status: 429 as const,
      body: {
        error: `Vui lòng chờ ${cooldown.retryAfterSec} giây trước khi thử lại.`,
        retryAfterSec: cooldown.retryAfterSec,
      },
    };
  }

  const hookResult = await triggerPagesDeployHook(env, logger);

  if (hookResult.ok) {
    await env.DB.prepare(
      `UPDATE publish_snapshots
       SET deploy_status = 'triggered', deploy_error = NULL, deploy_triggered_at = ?
       WHERE id = 'current'`
    )
      .bind(hookResult.triggeredAt)
      .run();

    return {
      status: 200 as const,
      body: {
        deployTriggered: true,
        deployStatus: 'triggered' as DeployStatus,
        deployError: null,
        deployTriggeredAt: hookResult.triggeredAt,
      },
    };
  }

  await env.DB.prepare(
    `UPDATE publish_snapshots
     SET deploy_status = 'failed', deploy_error = ?
     WHERE id = 'current'`
  )
    .bind(hookResult.error)
    .run();

  return {
    status: 200 as const,
    body: {
      deployTriggered: false,
      deployStatus: 'failed' as DeployStatus,
      deployError: hookResult.error,
    },
  };
}
