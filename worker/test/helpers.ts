import { applyD1Migrations, env, reset } from 'cloudflare:test';
import app from '../src/index';
import { generateTotpAtStep } from '../src/auth';
import type { Env } from '../src/types';
import { TEST_TOTP_SECRET } from './constants';

const ASSETS_STUB = {
  fetch: async () => new Response('Not found', { status: 404 }),
} as unknown as Fetcher;

export function makeEnv(overrides: Partial<Env> = {}): Env {
  return { ...(env as unknown as Env), ASSETS: ASSETS_STUB, ...overrides };
}

/** Vitest-plugin does NOT isolate D1 between tests; reset() wipes the schema, so re-apply migrations. */
export async function resetDb(): Promise<void> {
  await reset();
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
}

export function currentStep(): number {
  return Math.floor(Date.now() / 1000 / 30);
}

export async function adminCookie(env: Env = makeEnv(), secret: string = TEST_TOTP_SECRET): Promise<string> {
  const code = await generateTotpAtStep(secret, currentStep());
  const res = await app.request(
    '/api/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: env.ADMIN_ORIGIN },
      body: JSON.stringify({ code }),
    },
    env,
  );
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${await res.text()}`);
  return (res.headers.get('set-cookie') ?? '').split(';')[0];
}

/** 6-digit code that matches no secret within ±2 steps of `step` (never collides with a valid ±1 window). */
export async function wrongCode(secrets: string[], step: number): Promise<string> {
  const valid = new Set<string>();
  for (const s of secrets) {
    for (let d = -2; d <= 2; d++) valid.add(await generateTotpAtStep(s, step + d));
  }
  for (let n = 0; n < 1_000_000; n++) {
    const c = String(n).padStart(6, '0');
    if (!valid.has(c)) return c;
  }
  throw new Error('no wrong code found');
}
