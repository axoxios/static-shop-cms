import { defineConfig } from 'vitest/config';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import {
  TEST_ADMIN_ORIGIN,
  TEST_BUILD_API_KEY,
  TEST_DEPLOY_HOOK_URL,
  TEST_JWT_SECRET,
  TEST_R2_PUBLIC_URL,
  TEST_TOTP_SECRET,
} from './test/constants.ts';

const migrations = await readD1Migrations('./migrations');

export default defineConfig({
  plugins: [
    cloudflareTest({
      miniflare: {
        compatibilityDate: '2026-08-01',
        compatibilityFlags: ['nodejs_compat'],
        d1Databases: ['DB'],
        r2Buckets: ['IMAGES'],
        bindings: {
          TEST_MIGRATIONS: migrations,
          R2_PUBLIC_URL: TEST_R2_PUBLIC_URL,
          ADMIN_ORIGIN: TEST_ADMIN_ORIGIN,
          LOG_LEVEL: 'error',
          TOTP_SECRETS: TEST_TOTP_SECRET,
          JWT_SECRET: TEST_JWT_SECRET,
          BUILD_API_KEY: TEST_BUILD_API_KEY,
          PAGES_DEPLOY_HOOK_URL: TEST_DEPLOY_HOOK_URL,
        },
      },
    }),
  ],
  test: { setupFiles: ['./test/apply-migrations.ts'] },
});
