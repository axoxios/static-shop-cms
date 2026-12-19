import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAndComputeCatalog } from './catalog';
import { getBuildApiKey, getSiteUrl, getWorkerApiUrl } from './env';

const EMPTY_CATALOG = {
  version: 1,
  generated_at: '2026-12-19T00:00:00.000Z',
  categories: [],
  products: [],
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('env helpers', () => {
  it('trims values and strips trailing slashes', () => {
    vi.stubEnv('WORKER_API_URL', '  https://api.example.test/  ');
    vi.stubEnv('BUILD_API_KEY', ' key ');
    vi.stubEnv('SITE_URL', ' https://shop.example.test/ ');
    expect(getWorkerApiUrl()).toBe('https://api.example.test');
    expect(getBuildApiKey()).toBe('key');
    expect(getSiteUrl()).toBe('https://shop.example.test');
  });

  it('returns empty strings when env is missing', () => {
    vi.stubEnv('WORKER_API_URL', '');
    vi.stubEnv('BUILD_API_KEY', '');
    vi.stubEnv('SITE_URL', '');
    expect(getWorkerApiUrl()).toBe('');
    expect(getBuildApiKey()).toBe('');
    expect(getSiteUrl()).toBe('');
  });
});

describe('fetchAndComputeCatalog', () => {
  it('fails closed at build time when WORKER_API_URL or BUILD_API_KEY is missing', async () => {
    vi.stubEnv('WORKER_API_URL', '');
    vi.stubEnv('BUILD_API_KEY', '');
    await expect(fetchAndComputeCatalog()).rejects.toThrow(
      '[catalog] Missing required WORKER_API_URL or BUILD_API_KEY. Refusing to deploy an empty storefront.'
    );
  });

  it('fetches the catalog with the build API key and computes it', async () => {
    vi.stubEnv('WORKER_API_URL', 'https://api.example.test');
    vi.stubEnv('BUILD_API_KEY', 'key');
    const fetchStub = vi.fn(async () => new Response(JSON.stringify(EMPTY_CATALOG)));
    vi.stubGlobal('fetch', fetchStub);

    const catalog = await fetchAndComputeCatalog();

    expect(fetchStub).toHaveBeenCalledTimes(1);
    const [url, init] = fetchStub.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.example.test/api/build/catalog');
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('key');
    expect(catalog).toEqual({ generatedAt: '2026-12-19T00:00:00.000Z', categories: [], products: [] });
  });

  it('throws on a non-OK response', async () => {
    vi.stubEnv('WORKER_API_URL', 'https://api.example.test');
    vi.stubEnv('BUILD_API_KEY', 'key');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('err', { status: 500 }))
    );
    await expect(fetchAndComputeCatalog()).rejects.toThrow(
      '[catalog] Failed to fetch /api/build/catalog: HTTP 500'
    );
  });
});
