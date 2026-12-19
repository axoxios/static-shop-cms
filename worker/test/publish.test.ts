import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../src/index';
import { createLogger } from '../src/logger';
import { executePublish, retryDeployHook } from '../src/publish';
import { adminCookie, makeEnv, resetDb } from './helpers';
import type { Env } from '../src/types';

beforeEach(resetDb);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const logger = createLogger('error');

async function insertOversizedProducts(env: Env): Promise<void> {
  const description = 'x'.repeat(700_000);
  for (let i = 0; i < 4; i++) {
    await env.DB.prepare(`INSERT INTO products (id, slug, name, base_price, description) VALUES (?, ?, ?, ?, ?)`)
      .bind(`big-${i}`, `big-${i}`, `Big ${i}`, 1000, description)
      .run();
  }
}

describe('publish cooldown', () => {
  it('triggers the deploy hook once and rejects a second publish within 30s', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    const fetchMock = vi.fn(async () => new Response('ok', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const post = () =>
      app.request('/api/admin/publish', { method: 'POST', headers: { Cookie: cookie, Origin: env.ADMIN_ORIGIN } }, env);

    const first = await post();
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as {
      deployTriggered: boolean;
      deployStatus: string;
      snapshotSaved: boolean;
    };
    expect(firstBody.snapshotSaved).toBe(true);
    expect(firstBody.deployTriggered).toBe(true);
    expect(firstBody.deployStatus).toBe('triggered');

    const rowAfterFirst = await env.DB.prepare(
      `SELECT published_at FROM publish_snapshots WHERE id = 'current'`,
    ).first<{ published_at: string }>();

    const second = await post();
    expect(second.status).toBe(429);
    const retryAfter = second.headers.get('retry-after');
    expect(retryAfter).not.toBeNull();
    expect(Number(retryAfter)).toBeGreaterThanOrEqual(1);
    expect(Number(retryAfter)).toBeLessThanOrEqual(30);
    const secondBody = (await second.json()) as { retryAfterSec: number; retryAvailableAt: number };
    expect(secondBody.retryAfterSec).toBeGreaterThanOrEqual(1);
    expect(typeof secondBody.retryAvailableAt).toBe('number');

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const rowAfterSecond = await env.DB.prepare(
      `SELECT published_at FROM publish_snapshots WHERE id = 'current'`,
    ).first<{ published_at: string }>();
    expect(rowAfterSecond?.published_at).toBe(rowAfterFirst?.published_at);
  });
});

describe('snapshot size limit', () => {
  it('rejects a snapshot at or over 2 MB without consuming the cooldown', async () => {
    const env = makeEnv();
    await insertOversizedProducts(env);
    const fetchMock = vi.fn(async () => new Response('ok', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await executePublish(env, logger);
    expect(res.status).toBe(400);
    if (res.status === 400) expect(res.body.error).toContain('2 MB');

    expect(fetchMock).not.toHaveBeenCalled();

    const attempt = await env.DB.prepare(`SELECT value FROM meta WHERE key = 'last_publish_attempt_at'`).first<{
      value: string;
    }>();
    expect(attempt?.value).toBe('0');

    const count = await env.DB.prepare(`SELECT COUNT(*) AS c FROM publish_snapshots`).first<{ c: number }>();
    expect(count?.c).toBe(0);
  });
});

describe('snapshot write ordering and deploy hook failures', () => {
  it('persists the snapshot before invoking the deploy hook', async () => {
    const env = makeEnv();
    let snapshotExistedDuringHook = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const row = await env.DB.prepare(`SELECT id FROM publish_snapshots WHERE id = 'current'`).first();
        snapshotExistedDuringHook = row !== null;
        return new Response('ok', { status: 200 });
      }),
    );

    const res = await executePublish(env, logger);
    expect(res.status).toBe(200);
    expect(snapshotExistedDuringHook).toBe(true);
  });

  it('marks deploy failed, strips URLs from the error and keeps the snapshot', async () => {
    const env = makeEnv();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('connect ECONNREFUSED https://hooks.example.test/deploy');
      }),
    );

    const res = await executePublish(env, logger);
    expect(res.status).toBe(200);
    if (res.status === 200) {
      expect(res.body.deployTriggered).toBe(false);
      expect(res.body.deployStatus).toBe('failed');
    }

    const row = await env.DB.prepare(
      `SELECT deploy_status, deploy_error, payload_json FROM publish_snapshots WHERE id = 'current'`,
    ).first<{ deploy_status: string; deploy_error: string; payload_json: string }>();
    expect(row?.deploy_status).toBe('failed');
    expect(row?.deploy_error).not.toContain('hooks.example.test');
    expect(row?.deploy_error).toContain('[đã ẩn liên kết]');
    expect(row?.payload_json.length).toBeGreaterThan(0);
  });

  it('records HTTP failures from the deploy hook', async () => {
    const env = makeEnv();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('err', { status: 500 })),
    );

    const res = await executePublish(env, logger);
    expect(res.status).toBe(200);
    if (res.status === 200) {
      expect(res.body.deployStatus).toBe('failed');
      const body = res.body as { deployError: string | null };
      expect(body.deployError).toContain('HTTP 500');
    }
  });

  it('fails without calling fetch when the deploy hook URL is missing', async () => {
    const env = makeEnv({ PAGES_DEPLOY_HOOK_URL: '' });
    const fetchMock = vi.fn(async () => new Response('ok', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await executePublish(env, logger);
    expect(res.status).toBe(200);
    if (res.status === 200) {
      expect(res.body.deployStatus).toBe('failed');
      const body = res.body as { deployError: string | null };
      expect(body.deployError).toContain('Chưa cấu hình');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('retryDeployHook', () => {
  it('retries the hook without changing the stored snapshot', async () => {
    const env = makeEnv();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('boom');
      }),
    );
    const failed = await executePublish(env, logger);
    expect(failed.status).toBe(200);

    const before = await env.DB.prepare(`SELECT payload_json FROM publish_snapshots WHERE id = 'current'`).first<{
      payload_json: string;
    }>();

    await env.DB.prepare(`UPDATE meta SET value = ? WHERE key = 'last_publish_attempt_at'`)
      .bind(String(Date.now() - 31_000))
      .run();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('ok', { status: 200 })),
    );
    const res = await retryDeployHook(env, logger);
    expect(res.status).toBe(200);
    if (res.status === 200) {
      expect(res.body.deployTriggered).toBe(true);
      expect(res.body.deployStatus).toBe('triggered');
    }

    const row = await env.DB.prepare(
      `SELECT deploy_status, deploy_error, deploy_triggered_at, payload_json
       FROM publish_snapshots WHERE id = 'current'`,
    ).first<{
      deploy_status: string;
      deploy_error: string | null;
      deploy_triggered_at: string | null;
      payload_json: string;
    }>();
    expect(row?.deploy_status).toBe('triggered');
    expect(row?.deploy_error).toBeNull();
    expect(row?.deploy_triggered_at).toBeTruthy();
    expect(row?.payload_json).toBe(before?.payload_json);
  });

  it('enforces the cooldown on retry', async () => {
    const env = makeEnv();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('ok', { status: 200 })),
    );

    const first = await retryDeployHook(env, logger);
    expect(first.status).toBe(400);

    await executePublish(env, logger);
    const second = await retryDeployHook(env, logger);
    expect(second.status).toBe(429);
    if (second.status === 429) expect(second.body.retryAfterSec).toBeGreaterThanOrEqual(1);
  });

  it('returns 400 when there is no published snapshot', async () => {
    const res = await retryDeployHook(makeEnv(), logger);
    expect(res.status).toBe(400);
    if (res.status === 400) expect(res.body.error).toBe('Chưa có bản xuất bản nào để chạy lại.');
  });
});
