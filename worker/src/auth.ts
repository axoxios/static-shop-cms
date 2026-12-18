import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Env } from './types';

const TOTP_STEP_SECONDS = 30;
const TOTP_WINDOW = 1; // ±1 step (30s)
const MAX_LOGIN_FAILS = 5;
const LOCK_DURATION_MS = 5 * 60 * 1000;
const JWT_TTL_SECONDS = 24 * 60 * 60;
const SESSION_COOKIE_NAME = 'session';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function parseTotpSecrets(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim().toUpperCase().replace(/\s+/g, '').replace(/=+$/g, ''))
    .filter((s) => s.length > 0);
}

/**
 * Strictly fail-closed: both TOTP_SECRETS and JWT_SECRET must be configured.
 * There is intentionally NO ALLOW_NO_AUTH bypass flag.
 */
export function getAuthConfigError(env: Env): string | null {
  const secrets = parseTotpSecrets(env.TOTP_SECRETS);
  if (secrets.length === 0) {
    return 'Thiếu cấu hình TOTP_SECRETS trên máy chủ (fail-closed).';
  }
  if (!env.JWT_SECRET || env.JWT_SECRET.trim().length === 0) {
    return 'Thiếu cấu hình JWT_SECRET trên máy chủ (fail-closed).';
  }
  return null;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

function base32Decode(input: string): Uint8Array {
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (const ch of input) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new Error('Invalid Base32 character in TOTP secret');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(output);
}

async function generateTotpAtStep(secretBase32: string, step: number): Promise<string> {
  const keyBytes = base32Decode(secretBase32);
  const counter = new ArrayBuffer(8);
  const view = new DataView(counter);
  const high = Math.floor(step / 0x100000000);
  const low = step >>> 0;
  view.setUint32(0, high, false);
  view.setUint32(4, low, false);

  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const hmac = new Uint8Array(await crypto.subtle.sign('HMAC', key, counter));
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(binary % 1_000_000).padStart(6, '0');
}

export async function verifyTotpCode(
  env: Env,
  rawCode: string
): Promise<
  | { ok: true; matchedStep: number }
  | { ok: false; status: 400 | 401 | 429 | 503; error: string; lockedUntil?: number }
> {
  const configError = getAuthConfigError(env);
  if (configError) {
    return { ok: false, status: 503, error: configError };
  }

  const code = rawCode.trim();
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, status: 400, error: 'Mã xác thực phải gồm đúng 6 chữ số.' };
  }

  const now = Date.now();
  const metaRows = await env.DB.prepare(
    `SELECT key, value FROM meta WHERE key IN ('login_fail_count', 'login_locked_until', 'last_used_totp_step')`
  ).all<{ key: string; value: string }>();

  const meta = new Map(metaRows.results.map((r) => [r.key, r.value]));
  const lockedUntil = Number(meta.get('login_locked_until') ?? '0');
  const failCount = Number(meta.get('login_fail_count') ?? '0');
  const lastUsedStep = Number(meta.get('last_used_totp_step') ?? '0');

  if (lockedUntil > now) {
    const waitSec = Math.ceil((lockedUntil - now) / 1000);
    return {
      ok: false,
      status: 429,
      error: `Đăng nhập tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau ${waitSec} giây.`,
      lockedUntil,
    };
  }

  const secrets = parseTotpSecrets(env.TOTP_SECRETS);
  const currentStep = Math.floor(now / 1000 / TOTP_STEP_SECONDS);

  let matchedStep: number | null = null;
  for (const secret of secrets) {
    for (let offset = -TOTP_WINDOW; offset <= TOTP_WINDOW; offset++) {
      const candidateStep = currentStep + offset;
      const expected = await generateTotpAtStep(secret, candidateStep);
      if (constantTimeEqual(code, expected)) {
        matchedStep = candidateStep;
        break;
      }
    }
    if (matchedStep !== null) break;
  }

  if (matchedStep === null) {
    const nextFailCount = failCount + 1;
    const nextLockedUntil = nextFailCount >= MAX_LOGIN_FAILS ? now + LOCK_DURATION_MS : 0;
    await env.DB.batch([
      env.DB.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('login_fail_count', ?)`).bind(
        String(nextFailCount >= MAX_LOGIN_FAILS ? 0 : nextFailCount)
      ),
      env.DB.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('login_locked_until', ?)`).bind(
        String(nextLockedUntil)
      ),
    ]);

    if (nextLockedUntil > 0) {
      return {
        ok: false,
        status: 429,
        error: 'Nhập sai 5 lần liên tiếp. Tài khoản tạm khóa 5 phút.',
        lockedUntil: nextLockedUntil,
      };
    }
    return { ok: false, status: 401, error: 'Mã 2FA không chính xác.' };
  }

  if (matchedStep <= lastUsedStep) {
    return { ok: false, status: 401, error: 'Mã 2FA này đã được sử dụng. Vui lòng chờ mã mới.' };
  }

  await env.DB.batch([
    env.DB.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('login_fail_count', '0')`),
    env.DB.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('login_locked_until', '0')`),
    env.DB.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('last_used_totp_step', ?)`).bind(
      String(matchedStep)
    ),
  ]);

  return { ok: true, matchedStep };
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function importJwtKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signSessionJwt(secret: string): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payload = base64UrlEncode(
    new TextEncoder().encode(JSON.stringify({ sub: 'admin', iat: nowSec, exp: nowSec + JWT_TTL_SECONDS }))
  );
  const signingInput = `${header}.${payload}`;
  const key = await importJwtKey(secret);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput)));
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

export async function verifySessionJwt(secret: string, token: string): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(headerB64))) as { alg?: string };
    if (header.alg !== 'HS256') return false;

    const key = await importJwtKey(secret);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      base64UrlDecode(sigB64),
      new TextEncoder().encode(`${headerB64}.${payloadB64}`)
    );
    if (!valid) return false;

    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(payloadB64))) as {
      exp?: number;
      sub?: string;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    return payload.sub === 'admin' && typeof payload.exp === 'number' && payload.exp > nowSec;
  } catch {
    return false;
  }
}

export async function isAuthenticatedRequest(c: Context<{ Bindings: Env }>): Promise<boolean> {
  if (getAuthConfigError(c.env) !== null) return false;
  const token = getCookie(c, SESSION_COOKIE_NAME);
  if (!token) return false;
  return verifySessionJwt(c.env.JWT_SECRET!, token);
}

export function setSessionCookie(c: Context<{ Bindings: Env }>, token: string): void {
  const isSecure = !c.req.url.startsWith('http://127.0.0.1') && !c.req.url.startsWith('http://localhost');
  setCookie(c, SESSION_COOKIE_NAME, token, {
    path: '/',
    httpOnly: true,
    secure: isSecure,
    sameSite: 'Lax',
    maxAge: JWT_TTL_SECONDS,
  });
}

export function clearSessionCookie(c: Context<{ Bindings: Env }>): void {
  deleteCookie(c, SESSION_COOKIE_NAME, { path: '/' });
}

export function isValidAdminOrigin(c: Context<{ Bindings: Env }>): boolean {
  const expected = (c.env.ADMIN_ORIGIN ?? '').trim().replace(/\/+$/g, '');
  const actual = (c.req.header('origin') ?? '').trim().replace(/\/+$/g, '');
  if (!expected || !actual) return false;
  return actual === expected;
}
