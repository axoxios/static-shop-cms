import { describe, expect, it } from 'vitest';
import {
  constantTimeEqual,
  generateTotpAtStep,
  getAuthConfigError,
  parseTotpSecrets,
  signSessionJwt,
  verifySessionJwt,
} from '../src/auth';
import { makeEnv } from './helpers';
import { TEST_JWT_SECRET, TEST_TOTP_SECRET } from './constants';

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function buildJwt(secret: string, payload: Record<string, unknown>, alg = 'HS256'): Promise<string> {
  const header = base64Url(new TextEncoder().encode(JSON.stringify({ alg, typ: 'JWT' })));
  const body = base64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signingInput = `${header}.${body}`;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput)));
  return `${signingInput}.${base64Url(sig)}`;
}

describe('parseTotpSecrets', () => {
  it('returns empty array for undefined', () => {
    expect(parseTotpSecrets(undefined)).toEqual([]);
  });

  it('trims, upper-cases, strips spaces/padding and drops empties', () => {
    expect(parseTotpSecrets(' jbsw y3dp ehpk 3pxp= , KRSXG5CTMVRXEZLU ,,')).toEqual([
      'JBSWY3DPEHPK3PXP',
      'KRSXG5CTMVRXEZLU',
    ]);
  });
});

describe('getAuthConfigError', () => {
  it('returns null for a valid environment', () => {
    expect(getAuthConfigError(makeEnv())).toBeNull();
  });

  it('rejects missing TOTP_SECRETS', () => {
    expect(getAuthConfigError(makeEnv({ TOTP_SECRETS: undefined }))).toContain('TOTP_SECRETS');
  });

  it('rejects invalid Base32 at the first secret', () => {
    expect(getAuthConfigError(makeEnv({ TOTP_SECRETS: '!!!' }))).toContain('#1');
  });

  it('rejects invalid Base32 at the second secret', () => {
    expect(getAuthConfigError(makeEnv({ TOTP_SECRETS: `${TEST_TOTP_SECRET},ABC` }))).toContain('#2');
  });

  it('rejects missing JWT_SECRET and mentions 32', () => {
    const error = getAuthConfigError(makeEnv({ JWT_SECRET: undefined }));
    expect(error).toContain('JWT_SECRET');
    expect(error).toContain('32');
  });

  it('rejects a 31-character JWT_SECRET and accepts 32', () => {
    expect(getAuthConfigError(makeEnv({ JWT_SECRET: 'a'.repeat(31) }))).not.toBeNull();
    expect(getAuthConfigError(makeEnv({ JWT_SECRET: 'a'.repeat(32) }))).toBeNull();
  });
});

describe('constantTimeEqual', () => {
  it('treats equal strings as equal', () => {
    expect(constantTimeEqual('', '')).toBe(true);
    expect(constantTimeEqual('abc', 'abc')).toBe(true);
  });

  it('treats different strings as unequal', () => {
    expect(constantTimeEqual('abc', 'abd')).toBe(false);
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
  });
});

describe('generateTotpAtStep (RFC 6238 vectors, last 6 digits)', () => {
  const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

  // RFC 6238 publishes vectors at time T (seconds); the implementation takes the step = floor(T / 30).
  it('matches T=59 (step 1)', async () => {
    expect(await generateTotpAtStep(RFC_SECRET, 1)).toBe('287082');
  });

  it('matches T=1111111109 (step 37037036)', async () => {
    expect(await generateTotpAtStep(RFC_SECRET, 37037036)).toBe('081804');
  });

  it('matches T=1234567890 (step 41152263)', async () => {
    expect(await generateTotpAtStep(RFC_SECRET, 41152263)).toBe('005924');
  });

  it('matches T=2000000000 (step 66666666)', async () => {
    expect(await generateTotpAtStep(RFC_SECRET, 66666666)).toBe('279037');
  });

  it('matches T=20000000000 (step 666666666)', async () => {
    expect(await generateTotpAtStep(RFC_SECRET, 666666666)).toBe('353130');
  });
});

describe('JWT session tokens', () => {
  it('round-trips a freshly signed token', async () => {
    const token = await signSessionJwt(TEST_JWT_SECRET);
    expect(await verifySessionJwt(TEST_JWT_SECRET, token)).toBe(true);
  });

  it('rejects a token with a tampered payload', async () => {
    const token = await signSessionJwt(TEST_JWT_SECRET);
    const [header, , sig] = token.split('.');
    const tamperedPayload = base64Url(
      new TextEncoder().encode(JSON.stringify({ sub: 'admin', iat: 0, exp: 9999999999 })),
    );
    expect(await verifySessionJwt(TEST_JWT_SECRET, `${header}.${tamperedPayload}.${sig}`)).toBe(false);
  });

  it('rejects verification with a different secret', async () => {
    const token = await signSessionJwt(TEST_JWT_SECRET);
    expect(await verifySessionJwt(`${TEST_JWT_SECRET}-other`, token)).toBe(false);
  });

  it('rejects malformed tokens', async () => {
    expect(await verifySessionJwt(TEST_JWT_SECRET, 'abc')).toBe(false);
    expect(await verifySessionJwt(TEST_JWT_SECRET, 'a.b.c')).toBe(false);
  });

  it('rejects tokens whose header alg is not HS256', async () => {
    const token = await buildJwt(TEST_JWT_SECRET, { sub: 'admin', exp: Math.floor(Date.now() / 1000) + 600 }, 'none');
    expect(await verifySessionJwt(TEST_JWT_SECRET, token)).toBe(false);
  });

  it('rejects expired tokens, accepts valid ones and rejects a wrong subject', async () => {
    const now = Math.floor(Date.now() / 1000);
    const expired = await buildJwt(TEST_JWT_SECRET, { sub: 'admin', iat: now - 100, exp: now - 10 });
    expect(await verifySessionJwt(TEST_JWT_SECRET, expired)).toBe(false);

    const valid = await buildJwt(TEST_JWT_SECRET, { sub: 'admin', iat: now, exp: now + 600 });
    expect(await verifySessionJwt(TEST_JWT_SECRET, valid)).toBe(true);

    const wrongSub = await buildJwt(TEST_JWT_SECRET, { sub: 'other', exp: now + 600 });
    expect(await verifySessionJwt(TEST_JWT_SECRET, wrongSub)).toBe(false);
  });
});
