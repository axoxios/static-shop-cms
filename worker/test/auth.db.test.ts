import { beforeEach, describe, expect, it } from 'vitest';
import { generateTotpAtStep, verifyTotpCode } from '../src/auth';
import { currentStep, makeEnv, resetDb, wrongCode } from './helpers';
import { TEST_TOTP_SECRET, TEST_TOTP_SECRET_2 } from './constants';

beforeEach(resetDb);

describe('verifyTotpCode replay guard', () => {
  it('accepts a fresh code and rejects the same code again', async () => {
    const env = makeEnv();
    const code = await generateTotpAtStep(TEST_TOTP_SECRET, currentStep());

    const first = await verifyTotpCode(env, code);
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.secretIndex).toBe(0);
    }

    const second = await verifyTotpCode(env, code);
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.status).toBe(401);
      expect(second.error).toContain('đã được sử dụng');
    }
  });

  it('advances the matched step and rejects older codes', async () => {
    const env = makeEnv();
    const s = currentStep();
    const next = await generateTotpAtStep(TEST_TOTP_SECRET, s + 1);

    const forward = await verifyTotpCode(env, next);
    expect(forward.ok).toBe(true);
    if (forward.ok) {
      expect(forward.matchedStep).toBe(s + 1);
    }

    const older = await verifyTotpCode(env, await generateTotpAtStep(TEST_TOTP_SECRET, s));
    expect(older.ok).toBe(false);

    const again = await verifyTotpCode(env, next);
    expect(again.ok).toBe(false);
  });

  it('keeps replay state independent per secret', async () => {
    const env = makeEnv({ TOTP_SECRETS: `${TEST_TOTP_SECRET},${TEST_TOTP_SECRET_2}` });
    const s = currentStep();

    const first = await verifyTotpCode(env, await generateTotpAtStep(TEST_TOTP_SECRET, s));
    expect(first.ok).toBe(true);
    if (first.ok) expect(first.secretIndex).toBe(0);

    const second = await verifyTotpCode(env, await generateTotpAtStep(TEST_TOTP_SECRET_2, s));
    expect(second.ok).toBe(true);
    if (second.ok) expect(second.secretIndex).toBe(1);
  });

  it('accepts the next step (window edge) and rejects a step outside the ±1 window', async () => {
    const env = makeEnv();
    const s = currentStep();

    const edge = await verifyTotpCode(env, await generateTotpAtStep(TEST_TOTP_SECRET, s + 1));
    expect(edge.ok).toBe(true);

    await resetDb();
    const outside = await verifyTotpCode(makeEnv(), await generateTotpAtStep(TEST_TOTP_SECRET, s - 2));
    expect(outside.ok).toBe(false);
    if (!outside.ok) expect(outside.status).toBe(401);
  });
});

describe('verifyTotpCode lockout', () => {
  it('locks after 5 consecutive failures and blocks even a correct code', async () => {
    const env = makeEnv();
    const s = currentStep();
    const wrong = await wrongCode([TEST_TOTP_SECRET], s);

    for (let i = 0; i < 4; i++) {
      const res = await verifyTotpCode(env, wrong);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.status).toBe(401);
    }

    const fifth = await verifyTotpCode(env, wrong);
    expect(fifth.ok).toBe(false);
    if (!fifth.ok) {
      expect(fifth.status).toBe(429);
      expect(fifth.lockedUntil).toBeGreaterThan(Date.now());
    }

    const validButLocked = await verifyTotpCode(env, await generateTotpAtStep(TEST_TOTP_SECRET, currentStep()));
    expect(validButLocked.ok).toBe(false);
    if (!validButLocked.ok) {
      expect(validButLocked.status).toBe(429);
      expect(validButLocked.error).toContain('tạm khóa');
    }

    await env.DB.prepare(`UPDATE meta SET value = ? WHERE key = 'login_locked_until'`)
      .bind(String(Date.now() - 1000))
      .run();

    const unlocked = await verifyTotpCode(env, await generateTotpAtStep(TEST_TOTP_SECRET, currentStep()));
    expect(unlocked.ok).toBe(true);

    const failRow = await env.DB.prepare(`SELECT value FROM meta WHERE key = 'login_fail_count'`).first<{
      value: string;
    }>();
    expect(failRow?.value).toBe('0');
  });

  it('rejects a correct code while a future lock is seeded', async () => {
    const env = makeEnv();
    await env.DB.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('login_locked_until', ?)`)
      .bind(String(Date.now() + 60_000))
      .run();

    const res = await verifyTotpCode(env, await generateTotpAtStep(TEST_TOTP_SECRET, currentStep()));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(429);
  });

  it('resets the failure counter after a successful login', async () => {
    const env = makeEnv();
    const wrong = await wrongCode([TEST_TOTP_SECRET], currentStep());

    for (let i = 0; i < 4; i++) {
      const res = await verifyTotpCode(env, wrong);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.status).toBe(401);
    }

    const success = await verifyTotpCode(env, await generateTotpAtStep(TEST_TOTP_SECRET, currentStep() + 1));
    expect(success.ok).toBe(true);

    for (let i = 0; i < 4; i++) {
      const res = await verifyTotpCode(env, wrong);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.status).toBe(401);
    }
  });
});

describe('verifyTotpCode input validation and fail-closed', () => {
  it('rejects malformed codes with 400', async () => {
    const env = makeEnv();
    const short = await verifyTotpCode(env, '12345');
    expect(short.ok).toBe(false);
    if (!short.ok) expect(short.status).toBe(400);

    const alpha = await verifyTotpCode(env, 'abcdef');
    expect(alpha.ok).toBe(false);
    if (!alpha.ok) expect(alpha.status).toBe(400);
  });

  it('fails closed with 503 when auth secrets are missing or invalid', async () => {
    const noTotp = await verifyTotpCode(makeEnv({ TOTP_SECRETS: undefined }), '123456');
    expect(noTotp.ok).toBe(false);
    if (!noTotp.ok) expect(noTotp.status).toBe(503);

    const noJwt = await verifyTotpCode(makeEnv({ JWT_SECRET: undefined }), '123456');
    expect(noJwt.ok).toBe(false);
    if (!noJwt.ok) expect(noJwt.status).toBe(503);

    const shortJwt = await verifyTotpCode(makeEnv({ JWT_SECRET: 'short' }), '123456');
    expect(shortJwt.ok).toBe(false);
    if (!shortJwt.ok) expect(shortJwt.status).toBe(503);
  });
});
