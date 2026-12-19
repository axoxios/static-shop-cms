import { beforeEach, describe, expect, it } from 'vitest';
import app from '../src/index';
import { generateTotpAtStep } from '../src/auth';
import { adminCookie, currentStep, makeEnv, resetDb, wrongCode } from './helpers';
import { TEST_ADMIN_ORIGIN, TEST_BUILD_API_KEY, TEST_TOTP_SECRET } from './constants';

beforeEach(resetDb);

const INVALID_ENVS = [
  { label: 'missing TOTP_SECRETS', make: () => makeEnv({ TOTP_SECRETS: undefined }) },
  { label: 'invalid TOTP_SECRETS', make: () => makeEnv({ TOTP_SECRETS: 'not-base32!' }) },
  { label: 'missing JWT_SECRET', make: () => makeEnv({ JWT_SECRET: undefined }) },
  { label: 'short JWT_SECRET', make: () => makeEnv({ JWT_SECRET: 'short' }) },
];

describe('GET /api/health', () => {
  it('reports healthy with security headers', async () => {
    const res = await app.request('/api/health', {}, makeEnv());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, service: 'static-shop-cms-worker' });
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});

describe('fail-closed auth configuration', () => {
  for (const variant of INVALID_ENVS) {
    it(`returns 503 for ${variant.label}`, async () => {
      const env = variant.make();

      const status = await app.request('/api/auth/status', {}, env);
      expect(status.status).toBe(503);

      const admin = await app.request('/api/admin/categories', {}, env);
      expect(admin.status).toBe(503);

      const login = await app.request(
        '/api/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: TEST_ADMIN_ORIGIN },
          body: JSON.stringify({ code: '123456' }),
        },
        env,
      );
      expect(login.status).toBe(503);
    });
  }
});

describe('auth status & CSRF origin checks', () => {
  it('reports unauthenticated without a cookie', async () => {
    const res = await app.request('/api/auth/status', {}, makeEnv());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ authConfigured: true, authenticated: false });
  });

  it('rejects login without Origin', async () => {
    const res = await app.request(
      '/api/auth/login',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: '123456' }) },
      makeEnv(),
    );
    expect(res.status).toBe(403);
  });

  it('rejects login from a foreign Origin', async () => {
    const res = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://evil.test' },
        body: JSON.stringify({ code: '123456' }),
      },
      makeEnv(),
    );
    expect(res.status).toBe(403);
  });

  it('rejects logout without Origin', async () => {
    const res = await app.request('/api/auth/logout', { method: 'POST' }, makeEnv());
    expect(res.status).toBe(403);
  });

  it('rejects admin writes without Origin', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    const res = await app.request(
      '/api/admin/categories',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ name: 'X' }),
      },
      env,
    );
    expect(res.status).toBe(403);
  });
});

describe('login happy path', () => {
  it('sets a session cookie and reports authenticated afterwards', async () => {
    const env = makeEnv();
    const code = await generateTotpAtStep(TEST_TOTP_SECRET, currentStep());
    const res = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: TEST_ADMIN_ORIGIN },
        body: JSON.stringify({ code }),
      },
      env,
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ authenticated: true });

    const setCookie = (res.headers.get('set-cookie') ?? '').toLowerCase();
    expect(setCookie).toContain('session=');
    expect(setCookie).toContain('httponly');
    expect(setCookie).toContain('samesite=lax');
    expect(setCookie).toContain('path=/');

    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0];
    const status = await app.request('/api/auth/status', { headers: { Cookie: cookie } }, env);
    expect(await status.json()).toEqual({ authConfigured: true, authenticated: true });
  });

  it('rejects a wrong code with 401', async () => {
    const env = makeEnv();
    const wrong = await wrongCode([TEST_TOTP_SECRET], currentStep());
    const res = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: TEST_ADMIN_ORIGIN },
        body: JSON.stringify({ code: wrong }),
      },
      env,
    );
    expect(res.status).toBe(401);
  });
});

describe('admin middleware', () => {
  it('rejects requests without a valid session', async () => {
    const env = makeEnv();
    const noCookie = await app.request('/api/admin/categories', {}, env);
    expect(noCookie.status).toBe(401);

    const badCookie = await app.request('/api/admin/categories', { headers: { Cookie: 'session=not-a-jwt' } }, env);
    expect(badCookie.status).toBe(401);

    const cookie = await adminCookie(env);
    const ok = await app.request('/api/admin/categories', { headers: { Cookie: cookie } }, env);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ categories: [] });
  });

  it('creates categories, rejects duplicate slugs and lists products', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);
    const headers = { 'Content-Type': 'application/json', Cookie: cookie, Origin: TEST_ADMIN_ORIGIN };

    const created = await app.request(
      '/api/admin/categories',
      { method: 'POST', headers, body: JSON.stringify({ name: 'Áo', slug: 'ao' }) },
      env,
    );
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { category: { slug: string } };
    expect(createdBody.category.slug).toBe('ao');

    const duplicate = await app.request(
      '/api/admin/categories',
      { method: 'POST', headers, body: JSON.stringify({ name: 'Áo 2', slug: 'ao' }) },
      env,
    );
    expect(duplicate.status).toBe(409);

    const products = await app.request('/api/admin/products', { headers: { Cookie: cookie } }, env);
    expect(products.status).toBe(200);
    expect(await products.json()).toEqual({ products: [] });
  });
});

describe('GET /api/build/catalog', () => {
  it('returns 503 when BUILD_API_KEY is not configured', async () => {
    const res = await app.request('/api/build/catalog', {}, makeEnv({ BUILD_API_KEY: undefined }));
    expect(res.status).toBe(503);
  });

  it('returns 401 without or with a wrong API key', async () => {
    const env = makeEnv();
    const missing = await app.request('/api/build/catalog', {}, env);
    expect(missing.status).toBe(401);

    const wrong = await app.request('/api/build/catalog', { headers: { 'x-api-key': 'nope' } }, env);
    expect(wrong.status).toBe(401);
  });

  it('returns an empty catalog before the first publish', async () => {
    const env = makeEnv();
    const res = await app.request('/api/build/catalog', { headers: { 'x-api-key': TEST_BUILD_API_KEY } }, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      version: number;
      categories: unknown[];
      products: unknown[];
      generated_at: string;
    };
    expect(body.version).toBe(1);
    expect(body.categories).toEqual([]);
    expect(body.products).toEqual([]);
    expect(typeof body.generated_at).toBe('string');
  });

  it('streams the stored snapshot payload verbatim', async () => {
    const env = makeEnv();
    await env.DB.prepare(
      `INSERT INTO publish_snapshots (id, payload_json, published_revision, published_at)
       VALUES ('current', '{"version":1}', 1, '2026-12-19T00:00:00.000Z')`,
    ).run();

    const res = await app.request('/api/build/catalog', { headers: { 'x-api-key': TEST_BUILD_API_KEY } }, env);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('{"version":1}');
    expect(res.headers.get('content-type')).toContain('application/json');
  });
});
