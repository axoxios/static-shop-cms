# Engineering Hardening (static-shop-cms v0.2.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gia cố hạ tầng kỹ nghệ của `static-shop-cms` (test, CI, lockfile, LICENSE, lint/format, D1 migrations, restore drill, quy trình release, các mục "quan trọng") và phát hành `0.2.0` mà không đổi hành vi nghiệp vụ.

**Architecture:** Giữ nguyên kiến trúc 3 package độc lập (`worker/`, `storefront/`, `scripts/`) + thư mục gốc chỉ chứa dev-tooling. Worker được test bằng `@cloudflare/vitest-plugin` (workerd + D1 thật, dùng chính `worker/migrations/`). Storefront có Vitest thuần Node cho logic `catalog.ts`, `astro check` cho kiểu, và build tĩnh được kiểm chứng trong script integration local = CI. Hạ tầng phụ trợ: ESLint 10 flat config + Prettier, GitHub Actions, script restore drill dùng wrangler 4, script release tạo commit + tag (không push).

**Tech Stack:** Node ≥ 22 (`.nvmrc` = 22), TypeScript `~5.9.3`, Hono `^5.0.3`, wrangler `^4.176.0`, `@cloudflare/workers-types ^5.20261217.1`, Astro `^7.5.2`, `@astrojs/check ^0.9.12`, `@astrojs/sitemap ^3.7.8`, Vitest `^4.1.0`, `@cloudflare/vitest-plugin ^1.13.0`, ESLint `^10.17.0`, `typescript-eslint ^8.76.0`, `eslint-plugin-astro ^3.2.3`, Prettier `^3.10.3`, `prettier-plugin-astro ^1.1.2`.

**Spec:** `docs/superpowers/specs/2026-12-19-engineering-hardening-design.md` (đã được người dùng duyệt). Đọc spec trước khi làm bất kỳ task nào.

## Global Constraints

- Node ≥ 22 (`.nvmrc` ở gốc và `storefront/` = `22`; `engines.node >= 22` trong package gốc). Máy dev: Node 24.22.2 / npm 11.19.1. Chạy được trên Windows và Ubuntu.
- 3 package độc lập (`worker/`, `storefront/`, `scripts/`) + thư mục gốc **chỉ dev-tooling** (`private: true`). **Không** dùng npm workspaces. **Không** import chéo `../` trong mã deploy được. Mỗi thư mục có `package-lock.json` riêng; CI dùng `npm ci`.
- Không thêm phụ thuộc runtime mới cho Worker/Storefront. Worker không thêm runtime dep nào ngoài `hono`.
- Fail-closed auth là bất biến: thiếu/sai `TOTP_SECRETS` hoặc `JWT_SECRET` (rỗng, Base32 lỗi, < 32 ký tự) → mọi route `/api/admin/*`, `/api/auth/login`, `/api/auth/status` trả **503**. Không có `ALLOW_NO_AUTH`. Test phải khẳng định điều này.
- **Không push, không deploy** trong đợt này. Không di chuyển tag `v0.1.0` / `v0.1.1`.
- Không commit secret: `wrangler.toml`, `.dev.vars`, `.env*` vẫn gitignored (chỉ `*.example`).
- TypeScript ghim `~5.9.3` ở mọi nơi (root, worker, storefront).
- `compatibility_date = "2026-08-01"` trong `worker/wrangler.toml.example` và trong config test; `compatibilityFlags: ['nodejs_compat']` trong config test.
- Worker tests: `@cloudflare/vitest-plugin ^1.13.0` + `vitest ^4.1.0`; migrations đọc bằng `readD1Migrations('./migrations')` **trong `vitest.config.ts` (Node)** rồi truyền qua binding `TEST_MIGRATIONS`; file chạy trong workerd **không** import `readD1Migrations`.
- UI, thông điệp lỗi, tài liệu tiếp tục bằng **tiếng Việt**. **Không đổi** các chuỗi thông điệp lỗi hiện có (test khẳng định đúng chuỗi).
- Không đổi hành vi nghiệp vụ (giá, publish, auth, upload). Chỉ gia cố + bổ sung hạ tầng.
- Commit author `axoxios`. Dòng `Co-Authored-By:` chỉ thêm nếu người dùng xác nhận lúc duyệt plan (họ từng yêu cầu không thêm cho commit `46b2538`). Các commit message dưới đây ghi phần tiêu đề; thêm dòng attribution khi commit nếu được xác nhận.
- Với task hạ tầng, "test" là lệnh verification phải pass (exit 0).

## Review Focus

1. **Catalog rỗng / chưa publish** — build storefront phải thành công: `index.html` có empty state, `catalog.json` có `products: []`, không có trang `/san-pham/*`, sitemap không chứa `/san-pham/`. → Task 5 (`computeCatalog` rỗng) + Task 10 (`scripts/ci-assert.mjs empty` + bước build trong `scripts/integration.sh`).
2. **Thiếu env (`WORKER_API_URL`/`BUILD_API_KEY`/`SITE_URL`) truyền qua process env** — build phải fail-closed với thông điệp rõ, không tạo storefront rỗng. → Task 6 (`env.test.ts`) + Task 10 (bước build thiếu `BUILD_API_KEY` trong `scripts/integration.sh`).
3. **Publish dồn dập trong 30s** — chỉ lần đầu gọi Deploy Hook, snapshot chỉ ghi một lần, response 429 có header `Retry-After`. → Task 4 (`publish.test.ts`).
4. **TOTP ở biên step và replay** — mã ±1 step được chấp nhận, hết cửa sổ bị từ chối, mã đã dùng bị từ chối, secret khác cùng cửa sổ vẫn đăng nhập được. → Task 4 (`auth.db.test.ts`).
5. **Upload ở biên** — đúng 5 MB được nhận, > 5 MB và < 12 byte bị từ chối, SVG/HTML giả Content-Type bị từ chối, thiếu `R2_PUBLIC_URL` thì không gọi `R2.put`. → Task 4 (`upload.test.ts`).

## Sự thật đã kiểm chứng thật trên máy (2026-12-19) — không cần probe lại

- **`@cloudflare/vitest-plugin@1.13.0` KHÔNG cô lập storage giữa các test.** D1 dùng chung giữa các test trong cùng file. `reset()` từ `cloudflare:test` đưa DB về trạng thái **trước** setup → schema mất (`no such table`). Công thức đúng: trong `beforeEach` gọi `reset()` rồi `applyD1Migrations(env.DB, env.TEST_MIGRATIONS)` (đã verify pass).
- `{ ...env }` giữ nguyên binding hoạt động (`makeEnv(overrides)` dùng được). `vi.spyOn(globalThis,'fetch')` và `vi.stubGlobal('fetch', ...)` chạy trong workerd. D1 nhận row TEXT 700 KB; batch insert 210×10 KB ~124 ms → test > 2 MB khả thi. `File`/`FormData` 5 MB qua `app.request(path, init, env)` + R2 put/get chạy được.
- **Typing cho test:** `worker/test/env.d.ts` với `/// <reference types="@cloudflare/vitest-plugin/types" />`, `import type { D1Migration } from 'cloudflare:test'`, `import type { Env as WorkerEnv } from '../src/types'`, `declare global { namespace Cloudflare { interface Env extends WorkerEnv { TEST_MIGRATIONS: D1Migration[] } } }`. `tsc --noEmit` với `types: ["@cloudflare/workers-types"]`, `lib: ["ES2022","WebWorker"]` compile pass cả `test/**/*.ts` lẫn `vitest.config.ts` (top-level await OK).
- **Astro 7.5.2:** trong page/endpoint (code build-time), `import.meta.env.WORKER_API_URL` **thấy env truyền qua shell/CI** — không cần fallback `process.env`. Nhưng trong `astro.config.mjs`, `process.env.SITE_URL` **không** thấy `.env`; phải dùng `loadEnv(mode, process.cwd(), '')` của `vite` (shell env ưu tiên trước). Thiếu `SITE_URL` thì sitemap chỉ cảnh báo và bỏ qua, build vẫn exit 0 → fail-closed phải đến từ `BaseLayout`.
- `src/pages/robots.txt.ts` xuất ra `dist/robots.txt` kể cả khi `trailingSlash: 'always'`. `width`/`height`/`decoding`/`fetchpriority` qua `astro check` 0 lỗi (còn 1 hint deprecated `document.execCommand` ở `ShareButton.astro:28`, chấp nhận). `astro check` cần `vitest` được cài trong `storefront` để không báo lỗi thiếu module cho `vitest.config.ts`/test.
- **ESLint 10 stack cài được:** `eslint@^10.17.0`, `@eslint/js@^10.0.1`, `typescript-eslint@^8.76.0`, `eslint-plugin-astro@^3.2.3`, `prettier@^3.10.3`, `prettier-plugin-astro@^1.1.2`, `typescript@~5.9.3`, `globals@^17.15.0`. **KHÔNG cài `eslint-plugin-jsx-a11y@6.x`** (peer chặn ESLint 9 → `npm install` fail; là peer *optional* của plugin-astro, `astro.configs.recommended` không cần). `astro.configs.recommended` là flat config ESM.
- ESLint/TS config dự kiến báo đúng **1 lỗi thật** trong mã hiện tại: `no-useless-assignment` tại `worker/src/index.ts:216` (`let body: { code?: string } = {};` → `let body: { code?: string };` compile strict OK).
- Prettier với config dự kiến sẽ reformat 15 file hiện có → để dành commit `style: apply prettier` riêng.
- wrangler 4.176.0: `d1 migrations apply <db> --local -y` OK; `d1 export <db> --local --output=<path>` bắt buộc `--output`; `d1 execute --local --command --json` in **JSON thuần** ra stdout `[{"results":[...],"success":true,"meta":{...}}]`; `--cwd <dir>` được hỗ trợ cho `d1 ...` và `--output`/`--file` resolve **tương đối theo `--cwd`** → luôn truyền đường dẫn tuyệt đối. Export đầy đủ chứa schema + data + `d1_migrations`; import vào **DB trống** OK; import vào DB đã migrate → `UNIQUE constraint failed: d1_migrations.id`.

---

### Task 0: Commit tài liệu design + plan đã duyệt

**Files:**
- Modify: `docs/superpowers/specs/2026-12-19-engineering-hardening-design.md` (dòng 4, 21, 60, 83)
- Add (đã tạo): `docs/superpowers/plans/2026-12-19-engineering-hardening.md`

**Interfaces:**
- Consumes: —
- Produces: —

- [ ] **Step 1: Sửa header + tên plugin trong design cho nhất quán**
  - Dòng 4: `- **Trạng thái:** Chờ duyệt` → `- **Trạng thái:** Đã duyệt (2026-12-19)`.
  - Dòng 21 (§1 mục 1): `@cloudflare/vitest-pool-workers` → `@cloudflare/vitest-plugin`.
  - Dòng 60 (§6 bảng): `@cloudflare/vitest-pool-workers` → `@cloudflare/vitest-plugin`.
  - Dòng 83 (§7.2 tiêu đề): `**Worker — vitest-pool-workers:**` → `**Worker — vitest-plugin:**`.
  - Giữ nguyên dòng 78 (câu ghi chú lịch sử "đã bị deprecate và đổi tên") và các chỗ khác.

- [ ] **Step 2: Verify**

Run: `grep -n "vitest-pool-workers\|Trạng thái" docs/superpowers/specs/2026-12-19-engineering-hardening-design.md`
Expected: chỉ còn dòng 78 chứa `vitest-pool-workers`; trạng thái `Đã duyệt (2026-12-19)`.

- [ ] **Step 3: Commit**

```bash
git add docs/superpowers/specs/2026-12-19-engineering-hardening-design.md docs/superpowers/plans/2026-12-19-engineering-hardening.md
git commit -m "docs: add engineering hardening design and plan"
```

---

### Task 1: Root tooling, repo standards, release script, lockfiles

**Files:**
- Create: `package.json`, `package-lock.json` (generated), `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `.gitattributes`, `.nvmrc`, `LICENSE`, `SECURITY.md`, `scripts/release.mjs`, `.github/dependabot.yml`
- Modify: `.gitignore`, `worker/package.json` (license; + fix lint line `worker/src/index.ts:216`), `worker/package-lock.json` (generated mới), `storefront/package.json` (license), `storefront/package-lock.json` (mới), `scripts/package.json` (license), `scripts/package-lock.json` (mới), `storefront/.nvmrc` (mới)

**Interfaces:**
- Consumes: —
- Produces: root npm scripts `lint`, `lint:fix`, `format`, `format:check`, `release`; `node scripts/release.mjs <x.y.z>` (dùng lại ở Task 13).

- [ ] **Step 1: Kiểm tra trạng thái đầu vào**

Run: `git status --short && node -v && npm -v`
Expected: sạch (chỉ có thể còn `docs/superpowers/` nếu chưa làm Task 0); Node ≥ 22.

- [ ] **Step 2: Tạo `package.json` gốc (dev-tooling, không workspace, không version field)**

```json
{
  "name": "static-shop-cms",
  "private": true,
  "type": "module",
  "license": "MIT",
  "engines": { "node": ">=22" },
  "scripts": {
    "lint": "eslint .",
    "lint:fix": "eslint . --fix",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "release": "node scripts/release.mjs"
  },
  "devDependencies": {
    "@eslint/js": "^10.0.1",
    "eslint": "^10.17.0",
    "eslint-plugin-astro": "^3.2.3",
    "globals": "^17.15.0",
    "prettier": "^3.10.3",
    "prettier-plugin-astro": "^1.1.2",
    "typescript": "~5.9.3",
    "typescript-eslint": "^8.76.0"
  }
}
```
Không thêm `eslint-plugin-jsx-a11y` (xem phần đã kiểm chứng). Chạy `npm install --no-audit --no-fund` ở gốc để sinh `package-lock.json` + cài root `node_modules`.

- [ ] **Step 3: Thêm `license: "MIT"` vào `worker/package.json`, `storefront/package.json`, `scripts/package.json`** (giữ nguyên mọi trường khác). Sinh lockfile cho 3 thư mục với phiên bản hiện tại:

```bash
cd worker && npm install --package-lock-only --no-audit --no-fund && cd ..
cd storefront && npm install --package-lock-only --no-audit --no-fund && cd ..
cd scripts && npm install --package-lock-only --no-audit --no-fund && cd ..
```

- [ ] **Step 4: Tạo `eslint.config.js`**

```js
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import astro from 'eslint-plugin-astro';
import globals from 'globals';

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.astro/**',
      '**/.wrangler/**',
      '**/vendor/**',
      '**/package-lock.json',
      '**/.restore-drill/**',
      'docs/superpowers/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...astro.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
```

- [ ] **Step 5: Tạo `.prettierrc.json` và `.prettierignore`**

`.prettierrc.json`:
```json
{
  "singleQuote": true,
  "printWidth": 120,
  "trailingComma": "all",
  "plugins": ["prettier-plugin-astro"]
}
```
`.prettierignore`:
```text
**/node_modules/**
**/dist/**
**/.astro/**
**/.wrangler/**
**/vendor/**
**/package-lock.json
**/wrangler.toml
docs/superpowers/**
**/.restore-drill/**
```
(Lưu ý: chưa chạy `npm run format` ở task này — để dành Task 12. `wrangler.toml` bị ignore vì đó là file local không commit.)

- [ ] **Step 6: Sửa lỗi lint thật duy nhất trong mã hiện tại**

`worker/src/index.ts:216`: đổi `let body: { code?: string } = {};` → `let body: { code?: string };` (giữ nguyên `try/catch`; nhánh `catch` return nên TS strict chấp nhận).

- [ ] **Step 7: Tạo file chuẩn repo**

- `.gitattributes`:
  ```text
  * text=auto eol=lf
  *.min.js -text
  *.png binary
  *.jpg binary
  *.jpeg binary
  *.webp binary
  *.ico binary
  *.sql text eol=lf
  ```
- `.nvmrc` (gốc) và `storefront/.nvmrc`: nội dung `22` + newline.
- `LICENSE`: MIT License, `Copyright (c) 2026 axoxios`.
- `SECURITY.md`: ngắn gọn bằng tiếng Việt — không mở issue công khai cho lỗ hổng bảo mật; liên hệ riêng qua GitHub Security Advisories (hoặc email của maintainer); nêu phạm vi (Worker auth, upload, admin UI) và yêu cầu không đăng secret/exploit chi tiết công khai.
- `.gitignore`: thêm các dòng `**/.wrangler/`, `coverage/`, `**/.restore-drill/`, `wrangler-integration.log`, `storefront-fail.log`.

- [ ] **Step 8: Tạo `.github/dependabot.yml`** — `version: 2`, `updates` hàng tuần (`schedule.interval: weekly`) cho 4 ecosystem `npm` với `directory` lần lượt `/`, `/worker`, `/storefront`, `/scripts`, cộng `package-ecosystem: github-actions` với `directory: /`.

- [ ] **Step 9: Tạo `scripts/release.mjs`**

Hợp đồng: `node scripts/release.mjs <x.y.z>` (chạy từ bất kỳ đâu; gốc repo = `path.resolve(import.meta.dirname, '..')`). Dùng `node:child_process` (`execFileSync`), `node:fs`, `node:path`. Trên Windows gọi `npm.cmd` / `git` (dùng `process.platform === 'win32' ? 'npm.cmd' : 'npm'`, `shell: false`).
Thứ tự kiểm tra (exit 1, in `Lỗi: ...`, **không sửa gì** khi một check fail):
1. Tham số đúng 1 và khớp `/^\d+\.\d+\.\d+$/`.
2. `git rev-parse --abbrev-ref HEAD` === `main`.
3. `git status --porcelain` rỗng.
4. `CHANGELOG.md` có dòng khớp `^## \[<version>\] - \d{4}-\d{2}-\d{2}$` (multiline).
5. `git tag -l v<version>` rỗng.
Sau khi pass: với từng thư mục `worker`, `storefront`, `scripts` — đọc `package.json`, đặt `version`, ghi lại (2 spaces + newline); chạy `npm install --package-lock-only --ignore-scripts --no-audit --no-fund` trong thư mục đó. `git add` 3 `package.json` + 3 `package-lock.json`; `git commit -m "chore(release): v<version>"`; `git tag -a v<version> -m "v<version>"`; in ra các lệnh push cần chạy (`git push origin main` và `git push origin v<version>`) — **không** tự push. Không sửa `version` của `package.json` gốc (root không có trường `version`).

- [ ] **Step 10: Verify**

```bash
npm ci && npm run lint  # npm ci xác nhận lockfile gốc hợp lệ; lint exit 0
npx prettier --check eslint.config.js scripts/release.mjs package.json .prettierrc.json   # exit 0 (chỉ check file mới)
node scripts/release.mjs         # exit 1, "Lỗi:" thiếu tham số
node scripts/release.mjs 0.1.0   # exit 1, lỗi tag v0.1.0 đã tồn tại
node scripts/release.mjs 9.9.9   # exit 1, lỗi CHANGELOG thiếu heading
git status --short               # chỉ thấy các file task này (chưa commit)
```

- [ ] **Step 11: Commit**

```bash
git add package.json package-lock.json eslint.config.js .prettierrc.json .prettierignore .gitattributes .nvmrc LICENSE SECURITY.md .gitignore worker/package.json worker/package-lock.json worker/src/index.ts storefront/package.json storefront/package-lock.json storefront/.nvmrc scripts/package.json scripts/package-lock.json scripts/release.mjs .github/dependabot.yml
git commit -m "chore: add root tooling, lockfiles, repo standards"
```

---

### Task 2: Nâng dependency lên major mới nhất + `compatibility_date`

**Files:**
- Modify: `worker/package.json`, `worker/package-lock.json`, `storefront/package.json`, `storefront/package-lock.json`, `worker/wrangler.toml.example` (dòng `compatibility_date`)

**Interfaces:**
- Consumes: Task 1 lockfiles.
- Produces: các phiên bản dependency cố định cho toàn bộ task sau (vitest, vitest-plugin, astro, sitemap, check, TS `~5.9.3`).

- [ ] **Step 1: Sửa `worker/package.json`**

```json
{
  "name": "static-shop-cms-worker",
  "version": "0.1.1",
  "private": true,
  "type": "module",
  "license": "MIT",
  "scripts": {
    "dev": "wrangler dev",
    "deploy": "wrangler deploy",
    "typecheck": "tsc --noEmit",
    "db:init:local": "wrangler d1 execute shop-cms-db --local --file=./schema.sql",
    "db:init:remote": "wrangler d1 execute shop-cms-db --remote --file=./schema.sql"
  },
  "dependencies": {
    "hono": "^5.0.3"
  },
  "devDependencies": {
    "@cloudflare/vitest-plugin": "^1.13.0",
    "@cloudflare/workers-types": "^5.20261217.1",
    "typescript": "~5.9.3",
    "vitest": "^4.1.0",
    "wrangler": "^4.176.0"
  }
}
```
(Fallback chỉ khi vỡ thật, ghi vào CHANGELOG: `hono ^4.13.27` hoặc `@cloudflare/workers-types 4.20260702.1`.)

- [ ] **Step 2: Sửa `storefront/package.json`**

```json
{
  "name": "static-shop-cms-storefront",
  "version": "0.1.1",
  "private": true,
  "type": "module",
  "license": "MIT",
  "scripts": {
    "dev": "astro dev",
    "build": "astro build",
    "preview": "astro preview"
  },
  "dependencies": {
    "astro": "^7.5.2"
  },
  "devDependencies": {
    "@astrojs/check": "^0.9.12",
    "@astrojs/sitemap": "^3.7.8",
    "typescript": "~5.9.3",
    "vitest": "^4.1.0"
  }
}
```

- [ ] **Step 3: Cài lại + sinh lockfile; sửa `compatibility_date`**

```bash
cd worker && npm install --no-audit --no-fund && cd ..
cd storefront && npm install --no-audit --no-fund && cd ..
```
`worker/wrangler.toml.example`: `compatibility_date = "2024-12-01"` → `compatibility_date = "2026-08-01"`.

- [ ] **Step 4: Verify**

```bash
cd worker && npm run typecheck        # exit 0 (TS 5.9 + workers-types 5 + Hono 5)
cd ../storefront
# build thử với mock catalog (không cần worker):
node --input-type=commonjs -e "require('node:http').createServer((q,s)=>{s.setHeader('content-type','application/json');s.end(JSON.stringify({version:1,generated_at:new Date().toISOString(),categories:[],products:[]}))}).listen(8799,'127.0.0.1')" &
MOCK_PID=$!
sleep 1
WORKER_API_URL=http://127.0.0.1:8799 BUILD_API_KEY=test SITE_URL=https://shop.example.test npm run build   # exit 0
kill $MOCK_PID
```
Nếu Hono 5 hoặc Astro 7 vỡ thật ở bước này: áp dụng fallback trong bảng rủi ro spec §11 và ghi rõ lý do trong commit message + CHANGELOG (Task 11).

- [ ] **Step 5: Commit**

```bash
git add worker/package.json worker/package-lock.json storefront/package.json storefront/package-lock.json worker/wrangler.toml.example
git commit -m "chore: upgrade dependencies to latest majors"
```

---

### Task 3: D1 migrations thay `schema.sql`

**Files:**
- Create: `worker/migrations/0001_initial.sql`
- Delete: `worker/schema.sql`
- Modify: `worker/package.json` (scripts), `docs/setup.md:36-39`, `docs/architecture.md:30`, `README.md:40`, `DECISIONS.md:50`

**Interfaces:**
- Consumes: Task 2 `wrangler ^4.176.0`.
- Produces: thư mục `worker/migrations/` (Task 4 `readD1Migrations('./migrations')`, Task 9 drill, Task 10 integration); npm scripts `db:migrate:local`, `db:migrate:remote`.

- [ ] **Step 1: Tạo `worker/migrations/0001_initial.sql`**

Nội dung = `worker/schema.sql` hiện tại (dòng 4–94) **bỏ dòng `PRAGMA foreign_keys = ON;`**, thay 3 dòng header đầu bằng:
```sql
-- Cloudflare D1 migration 0001: initial schema
-- Apply with: npm run db:migrate:local | npm run db:migrate:remote
-- Do not edit a released migration; add NNNN_mo_ta.sql instead.
```
Giữ nguyên toàn bộ `CREATE TABLE IF NOT EXISTS ...`, indexes, và `INSERT OR IGNORE INTO meta ...` (5 key seed). Không sửa nội dung SQL nào khác.

- [ ] **Step 2: Xóa `worker/schema.sql` và cập nhật script `worker/package.json`**

Xóa `db:init:local` / `db:init:remote`; thêm:
```json
"db:migrate:local": "wrangler d1 migrations apply shop-cms-db --local",
"db:migrate:remote": "wrangler d1 migrations apply shop-cms-db --remote",
```

- [ ] **Step 3: Cập nhật tham chiếu tài liệu**

- `docs/setup.md`: thay khối bước 4 (dòng ~36–39) thành đoạn:
  ```markdown
  4. Áp dụng migrations lên D1 production:
     `npm run db:migrate:remote`
  ```
- `docs/architecture.md`: dòng 30 `Schema nằm tại \`worker/schema.sql\`, ...` → `Schema được quản lý bằng D1 migrations trong \`worker/migrations/\` (hiện tại \`0001_initial.sql\`), không có bảng \`settings\` và không có cột \`deleted_at\`:`. Thêm đoạn cuối mục "Thiết kế Database": quy ước mới — mọi thay đổi schema từ nay là file mới `worker/migrations/NNNN_mo_ta.sql` (số thứ tự tăng dần, ví dụ `0002_add_...sql`); **không sửa** migration đã phát hành; áp dụng local bằng `npm run db:migrate:local`, production bằng `npm run db:migrate:remote`.
- `README.md`: dòng 40 `npm run db:init:local` → `npm run db:migrate:local`.
- `DECISIONS.md`: dòng 50 `**Hệ quả cho schema (\`worker/schema.sql\`):**` → `**Hệ quả cho schema (\`worker/migrations/0001_initial.sql\`):**`.
- **Không** sửa `CHANGELOG.md` (mục cũ là lịch sử).

- [ ] **Step 4: Verify (apply thật trên state mới)**

```bash
cd worker
[ -f wrangler.toml ] || cp wrangler.toml.example wrangler.toml
rm -rf .wrangler/state
npx wrangler d1 migrations apply shop-cms-db --local -y      # exit 0, 0001_initial.sql ✅
npx wrangler d1 execute shop-cms-db --local --json --command="SELECT COUNT(*) AS c FROM meta"   # results[0].c === 5
npx wrangler d1 execute shop-cms-db --local --json --command="SELECT name FROM sqlite_master WHERE type='table' AND name='products'"  # có row
cd ..
grep -rn "schema\.sql\|db:init" --include="*.md" --include="*.json" --include="*.ts" --include="*.mjs" . --exclude-dir=node_modules --exclude-dir=.git --exclude=CHANGELOG.md --exclude-dir=superpowers
```
Expected: lệnh grep không in gì (exit 1). `worker/wrangler.toml` vừa tạo là gitignored — giữ lại dùng cho các task sau, không commit.

- [ ] **Step 5: Commit**

```bash
git add worker/migrations/0001_initial.sql worker/package.json docs/setup.md docs/architecture.md README.md DECISIONS.md
git rm worker/schema.sql
git commit -m "feat(worker): version schema with D1 migrations"
```

---

### Task 4: Worker test suite (vitest-plugin + workerd + D1 thật)

**Files:**
- Modify: `worker/src/auth.ts:80` (export `generateTotpAtStep`), `worker/package.json` (script `test`), `worker/tsconfig.json`
- Create: `worker/vitest.config.ts`, `worker/test/env.d.ts`, `worker/test/constants.ts`, `worker/test/apply-migrations.ts`, `worker/test/helpers.ts`, `worker/test/auth.unit.test.ts`, `worker/test/auth.db.test.ts`, `worker/test/upload.test.ts`, `worker/test/api.test.ts`, `worker/test/publish.test.ts`

**Interfaces:**
- Consumes: `worker/migrations/` (Task 3), `generateTotpAtStep`, `verifyTotpCode`, `signSessionJwt`, `verifySessionJwt`, `parseTotpSecrets`, `getAuthConfigError`, `constantTimeEqual` từ `src/auth.ts`; `uploadImageToR2`, `detectImageType`, `UploadError`, `MAX_UPLOAD_BYTES` từ `src/upload.ts`; `executePublish`, `retryDeployHook`, `getPublishStatus` từ `src/publish.ts`; `default app` từ `src/index.ts`; `createLogger` từ `src/logger.ts`.
- Produces: `generateTotpAtStep(secretBase32: string, step: number): Promise<string>`; test helpers dùng bởi các file test trong task này: `TEST_TOTP_SECRET`, `TEST_TOTP_SECRET_2`, `TEST_JWT_SECRET`, `TEST_BUILD_API_KEY`, `TEST_ADMIN_ORIGIN`, `TEST_R2_PUBLIC_URL`, `TEST_DEPLOY_HOOK_URL`, `makeEnv(overrides?: Partial<Env>): Env`, `resetDb(): Promise<void>`, `adminCookie(env?: Env, secret?: string): Promise<string>`, `wrongCode(secrets: string[], step: number): Promise<string>`.

- [ ] **Step 1: Export `generateTotpAtStep` (chỉ thêm `export`, không đổi hành vi)**

`worker/src/auth.ts`: `async function generateTotpAtStep(` → `export async function generateTotpAtStep(`.

- [ ] **Step 2: Thêm script test + tsconfig bao gồm test**

`worker/package.json` scripts: thêm `"test": "vitest run"`.
`worker/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true,
    "lib": ["ES2022", "WebWorker"],
    "types": ["@cloudflare/workers-types"]
  },
  "include": ["src/**/*.ts", "test/**/*.ts", "vitest.config.ts"]
}
```

- [ ] **Step 3: Tạo `worker/test/constants.ts`, `worker/test/env.d.ts`, `worker/vitest.config.ts`, `worker/test/apply-migrations.ts`**

`test/constants.ts`:
```ts
export const TEST_TOTP_SECRET = 'JBSWY3DPEHPK3PXP';
export const TEST_TOTP_SECRET_2 = 'KRSXG5CTMVRXEZLU';
export const TEST_JWT_SECRET = 'test-jwt-secret-that-is-at-least-32-characters-long';
export const TEST_BUILD_API_KEY = 'test-build-api-key';
export const TEST_ADMIN_ORIGIN = 'https://admin.example.test';
export const TEST_R2_PUBLIC_URL = 'https://media.example.test';
export const TEST_DEPLOY_HOOK_URL = 'https://hooks.example.test/deploy';
```
`test/env.d.ts`:
```ts
/// <reference types="@cloudflare/vitest-plugin/types" />
import type { D1Migration } from 'cloudflare:test';
import type { Env as WorkerEnv } from '../src/types';

declare global {
  namespace Cloudflare {
    interface Env extends WorkerEnv {
      TEST_MIGRATIONS: D1Migration[];
    }
  }
}
```
`vitest.config.ts` (đúng mẫu đã kiểm chứng; binding giả lấy từ `constants.ts`):
```ts
import { defineConfig } from 'vitest/config';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import {
  TEST_ADMIN_ORIGIN, TEST_BUILD_API_KEY, TEST_DEPLOY_HOOK_URL, TEST_JWT_SECRET,
  TEST_R2_PUBLIC_URL, TEST_TOTP_SECRET,
} from './test/constants';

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
```
`test/apply-migrations.ts`:
```ts
import { applyD1Migrations, env } from 'cloudflare:test';

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
```
**Không** import `readD1Migrations` trong file này.

- [ ] **Step 4: Tạo `worker/test/helpers.ts`**

```ts
import { applyD1Migrations, env, reset } from 'cloudflare:test';
import app from '../src/index';
import { generateTotpAtStep } from '../src/auth';
import type { Env } from '../src/types';
import { TEST_TOTP_SECRET } from './constants';

const ASSETS_STUB = { fetch: async () => new Response('Not found', { status: 404 }) } as unknown as Fetcher;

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
  for (const s of secrets) for (let d = -2; d <= 2; d++) valid.add(await generateTotpAtStep(s, step + d));
  for (let n = 0; n < 1_000_000; n++) {
    const c = String(n).padStart(6, '0');
    if (!valid.has(c)) return c;
  }
  throw new Error('no wrong code found');
}
```
(Chỉ import hằng `TEST_*` thực sự dùng — lint `@typescript-eslint/no-unused-vars` là error.)

- [ ] **Step 5: Viết `worker/test/auth.unit.test.ts` (failing trước khi export — chạy thấy fail nếu chưa export)**

Cases (mỗi `it` một ý, assert giá trị cụ thể):
- `parseTotpSecrets(undefined)` → `[]`; `parseTotpSecrets(' jbsw y3dp ehpk 3pxp= , KRSXG5CTMVRXEZLU ,,')` → `['JBSWY3DPEHPK3PXP', 'KRSXG5CTMVRXEZLU']`.
- `getAuthConfigError`:
  - `makeEnv()` → `null`; `makeEnv({ TOTP_SECRETS: undefined })` → chuỗi chứa `'TOTP_SECRETS'`;
  - `makeEnv({ TOTP_SECRETS: '!!!' })` → chứa `'#1'`; `makeEnv({ TOTP_SECRETS: `${TEST_TOTP_SECRET},ABC` })` → chứa `'#2'`;
  - `makeEnv({ JWT_SECRET: undefined })` → chứa `'JWT_SECRET'` và `'32'`; `makeEnv({ JWT_SECRET: 'a'.repeat(31) })` → khác `null`; `makeEnv({ JWT_SECRET: 'a'.repeat(32) })` → `null`.
- `constantTimeEqual`: `('', '')` true; `('abc','abc')` true; `('abc','abd')` false; `('abc','abcd')` false.
- `generateTotpAtStep('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', step)` (6 chữ số cuối của vector RFC 6238):
  `59 → '287082'`, `1111111109 → '081804'`, `1234567890 → '005924'`, `2000000000 → '279037'`, `20000000000 → '353130'`.
- JWT (`const secret = TEST_JWT_SECRET`): `signSessionJwt(secret)` verify true; token bị sửa payload → false; verify với secret khác → false; token malformed `'abc'` / `'a.b.c'` → false; header `{"alg":"none"}` → false.
- Hết hạn: tự dựng token HS256 bằng HMAC trong test (`base64url(header) + '.' + base64url(payload) + '.' + base64url(sig)` với header `{alg:'HS256',typ:'JWT'}`): payload `{sub:'admin', iat: now-100, exp: now-10}` → `verifySessionJwt` false; payload `{sub:'admin', iat: now, exp: now+600}` → true; payload `{sub:'other', exp: now+600}` → false.

- [ ] **Step 6: Viết `worker/test/auth.db.test.ts`** (`beforeEach(resetDb)`)

Ghi chú chống flake: trong mỗi test lấy `const s = currentStep()` **tại thời điểm gọi**; mã cho `s` và `s+1` luôn nằm trong cửa sổ ±1 kể cả khi đồng hồ vừa chuyển step; mã cho `s-2` luôn ngoài cửa sổ.
- **replay guard:** `code = await generateTotpAtStep(TEST_TOTP_SECRET, currentStep())`; `verifyTotpCode(env, code)` → `ok:true, secretIndex:0`; gọi lại cùng code → `ok:false, status:401`, `error` chứa `'đã được sử dụng'`.
- **step tiến đúng:** dùng mã cho `s+1` → `ok:true, matchedStep: s+1`; sau đó mã cho `s` → `ok:false, status:401` (đã dùng); mã `s+1` lần nữa → 401.
- **replay độc lập theo secret:** `env2 = makeEnv({ TOTP_SECRETS: `${TEST_TOTP_SECRET},${TEST_TOTP_SECRET_2}` })`; mã secret 1 → ok `secretIndex:0`; mã secret 2 cùng step → ok `secretIndex:1`.
- **biên ±1:** mã `currentStep()+1` → ok (DB mới); mã `currentStep()-2` → 401.
- **lockout 5 lần:** `w = await wrongCode([TEST_TOTP_SECRET], s)`; 4 lần `verifyTotpCode(env, w)` → mỗi lần `status:401`; lần 5 → `status:429`, `lockedUntil > Date.now()`; mã đúng (mới tính) → `status:429`, error chứa `'tạm khóa'`; seed mở khóa: `UPDATE meta SET value = ? WHERE key='login_locked_until'` bind `String(Date.now() - 1000)`; mã đúng → `ok:true`; `SELECT value FROM meta WHERE key='login_fail_count'` === `'0'`.
- **seed đang khóa tương lai:** `INSERT OR REPLACE INTO meta (key, value) VALUES ('login_locked_until', ?)` bind `String(Date.now() + 60_000)` → mã đúng → `status:429`.
- **reset sau đăng nhập thành công:** 4 lần sai (401) → mã đúng → `ok:true` → `login_fail_count === '0'` → 4 lần sai nữa vẫn `status:401` (không còn 429).
- **định dạng sai:** `'12345'` → 400; `'abcdef'` → 400.
- **fail-closed:** `makeEnv({ TOTP_SECRETS: undefined })` → 503; `makeEnv({ JWT_SECRET: undefined })` → 503; `makeEnv({ JWT_SECRET: 'short' })` → 503.

- [ ] **Step 7: Viết `worker/test/upload.test.ts`** (`beforeEach(resetDb)`)

- `detectImageType`: PNG magic (8 byte + 4 byte) → `{ext:'png', contentType:'image/png'}`; JPEG `FF D8 FF E0 ...` 12 byte → jpg; WebP `'RIFF' + 4 byte + 'WEBP'` 12 byte → webp; 11 byte PNG-magic → `null`; chuỗi `<svg xmlns="http://www.w3.org/2000/svg"></svg>` → `null`; `<html><body>x</body></html>` → `null`.
- `uploadImageToR2(env, pngFile(16))` → `r2Key` khớp `/^products\/[0-9a-f-]+\.png$/`, `url === `${TEST_R2_PUBLIC_URL}/${r2Key}``, `contentType === 'image/png'`, `size === 16`; `await env.IMAGES.get(r2Key)` khác `null`.
- **đúng 5 MB:** `bytes = new Uint8Array(MAX_UPLOAD_BYTES)` (5*1024*1024) đặt 8 byte PNG magic ở đầu; `File` `max.png` type `image/png` → resolve, `size === 5 * 1024 * 1024`.
- **5 MB + 1:** `new Uint8Array(MAX_UPLOAD_BYTES + 1)` có magic → reject `UploadError` `status 400`, message chứa `'5 MB'`.
- **rỗng:** `new Uint8Array(0)` → `UploadError` 400 message `'Tệp ảnh rỗng.'`.
- **< 12 byte:** 11 byte bắt đầu `FF D8 FF` → `UploadError` 400 message chứa `'Định dạng ảnh không hợp lệ'`.
- **giả Content-Type:** nội dung `<svg ...>` với File name `x.png` type `image/png` → 400; nội dung `<html>` type `image/png` → 400.
- **thiếu `R2_PUBLIC_URL`:** `envNoUrl = makeEnv({ R2_PUBLIC_URL: '' })`, `put = vi.fn()`, `envSpy = { ...envNoUrl, IMAGES: { put } as unknown as R2Bucket }` → `uploadImageToR2(envSpy, pngFile(16))` reject `UploadError` 500 message chứa `'R2_PUBLIC_URL'`; `expect(put).not.toHaveBeenCalled()`. Tương tự `'ftp://x'` → 500.
- **route:** login bằng `adminCookie(env)`; `FormData` với PNG 16 byte → `POST /api/admin/uploads` (headers `Cookie`, `Origin`) → 201 JSON có `r2Key`, `url`; FormData với nội dung SVG → 400.

- [ ] **Step 8: Viết `worker/test/api.test.ts`** (`beforeEach(resetDb)`)

- `GET /api/health` → 200 `{ ok: true, service: 'static-shop-cms-worker' }`; headers có `x-content-type-options: nosniff`, `x-frame-options: DENY`, `cache-control: no-store`.
- **fail-closed 503:** với mỗi `makeEnv({ TOTP_SECRETS: undefined })`, `makeEnv({ TOTP_SECRETS: 'not-base32!' })`, `makeEnv({ JWT_SECRET: undefined })`, `makeEnv({ JWT_SECRET: 'short' })`: `GET /api/auth/status` → 503; `GET /api/admin/categories` → 503; `POST /api/auth/login` (Origin đúng, body `{"code":"123456"}`) → 503.
- `GET /api/auth/status` env đủ, không cookie → 200 `{ authConfigured: true, authenticated: false }`.
- **CSRF 403:** `POST /api/auth/login` không `Origin` → 403; `Origin: 'https://evil.test'` → 403; `POST /api/auth/logout` không `Origin` → 403; sau khi login, `POST /api/admin/categories` không `Origin` → 403.
- **login happy path:** `POST /api/auth/login` với mã đúng (`generateTotpAtStep(TEST_TOTP_SECRET, currentStep())`), `Origin: TEST_ADMIN_ORIGIN` → 200 `{authenticated:true}`; `set-cookie` chứa `session=`, `httponly` (case-insensitive), `samesite=lax`, `path=/`; `GET /api/auth/status` kèm `Cookie` → `authenticated:true`.
- **login sai mã:** `wrongCode([TEST_TOTP_SECRET], currentStep())` → 401.
- **middleware admin 401:** `GET /api/admin/categories` không cookie → 401; cookie `session=not-a-jwt` → 401; cookie hợp lệ → 200 `{categories: []}`.
- **admin CRUD sanity:** cookie + Origin; `POST /api/admin/categories` body `{name:'Áo', slug:'ao'}` → 201 `category.slug === 'ao'`; lặp lại cùng slug → 409; `GET /api/admin/products` → 200 `{products: []}`.
- **`GET /api/build/catalog`:** `makeEnv({ BUILD_API_KEY: undefined })` → 503; env đủ + không header → 401; sai key → 401; key đúng + chưa có snapshot → 200 `{version:1, categories: [], products: []}` (thêm `generated_at` string); sau khi `INSERT INTO publish_snapshots (id, payload_json, published_revision, published_at) VALUES ('current', '{"version":1}', 1, '2026-12-19T00:00:00.000Z')` → 200, body text đúng `'{"version":1}'`, `content-type` chứa `application/json`.

- [ ] **Step 9: Viết `worker/test/publish.test.ts`** (`beforeEach(resetDb)`; `afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); })`; `const logger = createLogger('error')`)

- **cooldown 30s qua route (Review Focus #3):** env = `makeEnv()`; `cookie = await adminCookie(env)`; stub fetch `vi.fn(async () => new Response('ok', { status: 200 }))`; `post = () => app.request('/api/admin/publish', { method: 'POST', headers: { Cookie: cookie, Origin: env.ADMIN_ORIGIN } }, env)`.
  - Lần 1: 200, body `deployTriggered:true`, `deployStatus:'triggered'`, `snapshotSaved:true`; đọc `published_at` từ `publish_snapshots WHERE id='current'`.
  - Lần 2 ngay sau: 429; header `retry-after` tồn tại, `Number(...)` trong `[1, 30]`; body có `retryAfterSec` & `retryAvailableAt`.
  - `fetchMock` được gọi **1 lần**; `published_at` không đổi (snapshot chỉ ghi một lần).
- **snapshot > 2 MB:** 4 sản phẩm (mỗi sản phẩm `description = 'x'.repeat(700_000)`, insert `products (id, slug, name, base_price, description)`); stub fetch; `res = await executePublish(makeEnv(), logger)` → `res.status === 400`, `res.body.error` chứa `'2 MB'`; `fetchMock` không được gọi; `meta.last_publish_attempt_at === '0'`; `COUNT(*) FROM publish_snapshots === 0`.
- **snapshot ghi trước hook:** stub fetch có implementation kiểm tra ngay bên trong: `const row = await env.DB.prepare("SELECT id FROM publish_snapshots WHERE id='current'").first(); snapshotExistedDuringHook = row !== null; return new Response('ok', { status: 200 });` → sau `executePublish` `snapshotExistedDuringHook === true`.
- **hook lỗi (throw có URL):** stub fetch `vi.fn(async () => { throw new Error('connect ECONNREFUSED https://hooks.example.test/deploy'); })`; `res = await executePublish(env, logger)` → `status 200`, `body.deployTriggered === false`, `body.deployStatus === 'failed'`; row `publish_snapshots`: `deploy_status === 'failed'`, `deploy_error` **không** chứa `'hooks.example.test'`, chứa `'[đã ẩn liên kết]'`, `payload_json` khác rỗng.
- **hook trả HTTP 500:** stub fetch `new Response('err', { status: 500 })` → `deployStatus:'failed'`, `deployError` chứa `'HTTP 500'`.
- **thiếu hook URL:** `makeEnv({ PAGES_DEPLOY_HOOK_URL: '' })` → failed, `deployError` chứa `'Chưa cấu hình'`; fetch không được gọi.
- **retry-deploy:** publish với fetch throw → failed; `UPDATE meta SET value = ? WHERE key = 'last_publish_attempt_at'` bind `String(Date.now() - 31_000)`; stub fetch 200; `res = await retryDeployHook(env, logger)` → `status 200`, `body.deployTriggered === true`, `body.deployStatus === 'triggered'`; row `deploy_status === 'triggered'`, `deploy_error === null`, `deploy_triggered_at` truthy, `payload_json` không đổi so với trước retry; gọi `retryDeployHook` lần nữa ngay → `status 429`, `retryAfterSec >= 1`.
- **retry khi chưa có snapshot:** `retryDeployHook(makeEnv(), logger)` → `status 400`, body error `'Chưa có bản xuất bản nào để chạy lại.'`.

- [ ] **Step 10: Verify**

```bash
cd worker
npm run typecheck     # exit 0
npm test              # tất cả pass, 5 file test
```
Nếu fail do môi trường: xem lại các sự thật đã kiểm chứng ở đầu plan; **không** hạ chuẩn assertion fail-closed.

- [ ] **Step 11: Commit**

```bash
git add worker/src/auth.ts worker/package.json worker/tsconfig.json worker/vitest.config.ts worker/test
git commit -m "test(worker): add vitest suite on workerd and D1"
```

---

### Task 5: Storefront — Vitest cho logic catalog (`computeProduct` / `computeCatalog`)

**Files:**
- Modify: `storefront/src/lib/catalog.ts:90,131-158`, `storefront/package.json` (script `test`)
- Create: `storefront/vitest.config.ts`, `storefront/src/lib/catalog.test.ts`

**Interfaces:**
- Consumes: `storefront/vitest.config.ts` dùng `vitest` đã có (Task 2).
- Produces: `export function computeProduct(raw: RawProduct, categoryMap: Map<string, RawCategory>): ComputedProduct`; `export function computeCatalog(raw: RawCatalogSnapshot): ComputedCatalog`; `export async function fetchAndComputeCatalog(): Promise<ComputedCatalog>`; `getCatalog()` cũng trả `Promise<ComputedCatalog>` (giữ cache).

- [ ] **Step 1: Sửa `catalog.ts`**

- `function computeProduct(...)` → `export function computeProduct(...)` (giữ nguyên thân hàm — hành vi không đổi).
- Thêm `export function computeCatalog(raw: RawCatalogSnapshot): ComputedCatalog` với thân:
  ```ts
  const categoryMap = new Map(raw.categories.map((c) => [c.id, c]));
  return {
    generatedAt: raw.generated_at,
    categories: raw.categories,
    products: raw.products.map((p) => computeProduct(p, categoryMap)),
  };
  ```
- `async function fetchAndComputeCatalog()` → `export async function fetchAndComputeCatalog()` và thay đoạn cuối (từ `const raw = ...` đến `return {...}`) bằng `return computeCatalog((await res.json()) as RawCatalogSnapshot);`.
- Giữ nguyên thông điệp lỗi hiện tại (`[catalog] Missing required ...`, `[catalog] Failed to fetch /api/build/catalog: HTTP ...`) — Task 6 sẽ đổi nguồn env nhưng giữ chuỗi.

- [ ] **Step 2: Tạo `storefront/vitest.config.ts` + script test**

`vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { environment: 'node' },
});
```
`storefront/package.json` scripts: thêm `"test": "vitest run"`.

- [ ] **Step 3: Viết `storefront/src/lib/catalog.test.ts` (failing trước Step 1 nếu chưa export)**

Fixture helper trong test:
```ts
function product(overrides: Partial<RawProduct> = {}): RawProduct {
  return {
    id: 'p1', slug: 'p1', name: 'SP', category_id: 'c1', base_price: 100_000, original_price: null,
    description: '', status: 'active', sort_order: 0, updated_at: '2026-12-19T00:00:00.000Z',
    images: [], specs: [], variants: [], ...overrides,
  };
}
function variant(overrides: Partial<RawProductVariant> = {}): RawProductVariant {
  return { id: 'v', name: 'V', price: 100_000, original_price: null, r2_key: null, image_url: null, status: 'active', sort_order: 0, ...overrides };
}
const categoryMap = new Map([['c1', { id: 'c1', name: 'Áo', slug: 'ao', sort_order: 0 }]]);
```
Cases (mỗi `it` kiểm tra đúng các giá trị sau):
1. Không có variant: `product({ base_price: 100_000, original_price: 125_000 })` → `displayMinPrice 100_000`, `maxDiscountPct 20`, `effectiveOutOfStock false`.
2. Không variant, `status: 'out_of_stock'` → `effectiveOutOfStock true`, `maxDiscountPct 0`.
3. Variant hỗn hợp: active `80000/100000`, oos `50000/100000` → `displayMinPrice 80000`, `maxDiscountPct 20`, `effectiveOutOfStock false`.
4. Toàn bộ variant OOS: `50000/80000`, `70000/90000` → `displayMinPrice 50000`, `effectiveOutOfStock true`, `maxDiscountPct 0`.
5. Discount max trong active: `80000/100000` (20%), `90000/150000` (40%) → `displayMinPrice 80000`, `maxDiscountPct 40`.
6. `product.status: 'out_of_stock'` nhưng variant active → `effectiveOutOfStock true`, `maxDiscountPct 0`, `displayMinPrice` = min active.
7. `original_price <= price` hoặc `null` → `maxDiscountPct 0`.
8. Ảnh: `images: []` → `coverUrl === PLACEHOLDER_IMAGE`; có 2 ảnh → `coverUrl === images[0].url`.
9. Category: `category_id: null` → `categoryName null`, `categorySlug null`; `category_id: 'unknown'` → `null/null`; `'c1'` → `'Áo'/'ao'`.
10. `computeCatalog({ version: 1, generated_at: '2026-12-19T00:00:00.000Z', categories: [], products: [] })` → `{ generatedAt: '2026-12-19T00:00:00.000Z', categories: [], products: [] }` (Review Focus #1).
11. `computeCatalog` với 1 category + 1 product gắn `category_id: 'c1'` → `products[0].categoryName === 'Áo'`, `products[0].categorySlug === 'ao'`.

- [ ] **Step 4: Verify**

```bash
cd storefront
npm test        # pass hết
npx astro check # 0 errors (1 hint execCommand chấp nhận)
```

- [ ] **Step 5: Commit**

```bash
git add storefront/src/lib/catalog.ts storefront/src/lib/catalog.test.ts storefront/vitest.config.ts storefront/package.json
git commit -m "test(storefront): cover catalog pricing rules"
```

---

### Task 6: Storefront — env typing, `astro check`, sitemap, robots.txt

**Files:**
- Create: `storefront/src/env.d.ts`, `storefront/src/lib/env.ts`, `storefront/src/lib/env.test.ts`, `storefront/src/lib/robots.ts`, `storefront/src/lib/robots.test.ts`, `storefront/src/pages/robots.txt.ts`
- Modify: `storefront/src/lib/catalog.ts` (dùng env helpers), `storefront/src/layouts/BaseLayout.astro:23-26`, `storefront/astro.config.mjs`, `storefront/package.json` (script `check`)

**Interfaces:**
- Consumes: `fetchAndComputeCatalog`, `computeCatalog` (Task 5).
- Produces: `getWorkerApiUrl(): string`, `getBuildApiKey(): string`, `getSiteUrl(): string` (đều trả trimmed; URL bỏ `/` cuối; không throw); `buildRobotsTxt(siteUrl: string): string` trong `src/lib/robots.ts` (throw `'[robots.txt] Missing required SITE_URL environment variable.'` khi rỗng); endpoint `src/pages/robots.txt.ts` chỉ gọi 2 hàm trên.

- [ ] **Step 1: Tạo `storefront/src/env.d.ts`**

```ts
/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly WORKER_API_URL?: string;
  readonly BUILD_API_KEY?: string;
  readonly SITE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
```

- [ ] **Step 2: Tạo `storefront/src/lib/env.ts`** (chỉ `import.meta.env` — đã kiểm chứng Astro 7 thấy env truyền qua process env lúc build)

```ts
type EnvName = 'WORKER_API_URL' | 'BUILD_API_KEY' | 'SITE_URL';

function readEnv(name: EnvName): string {
  const value = import.meta.env[name];
  return typeof value === 'string' ? value.trim() : '';
}

export function getWorkerApiUrl(): string {
  return readEnv('WORKER_API_URL').replace(/\/+$/g, '');
}

export function getBuildApiKey(): string {
  return readEnv('BUILD_API_KEY');
}

export function getSiteUrl(): string {
  return readEnv('SITE_URL').replace(/\/+$/g, '');
}
```

- [ ] **Step 3: Refactor `catalog.ts` và `BaseLayout.astro` sang helper — giữ nguyên thông điệp lỗi**

- `catalog.ts` trong `fetchAndComputeCatalog`: `const workerUrl = getWorkerApiUrl(); const buildApiKey = getBuildApiKey();` (import từ `./env`). Giữ nguyên khối `if (!workerUrl || !buildApiKey) throw new Error('[catalog] Missing required WORKER_API_URL or BUILD_API_KEY. Refusing to deploy an empty storefront.');` và phần còn lại.
- `BaseLayout.astro` frontmatter: thay 3 dòng đọc `SITE_URL` bằng `const rawSiteUrl = getSiteUrl();` (import `getSiteUrl` từ `../lib/env`), giữ nguyên `if (!rawSiteUrl) { throw new Error('[BaseLayout] Missing required SITE_URL environment variable for canonical/OG tags.'); }`.

- [ ] **Step 4: Tạo `storefront/src/lib/robots.ts` + endpoint `storefront/src/pages/robots.txt.ts`**

`src/lib/robots.ts` (logic tách khỏi endpoint để test được bằng Vitest Node, tránh module specifier `robots.txt` mơ hồ):
```ts
export function buildRobotsTxt(siteUrl: string): string {
  const base = siteUrl.trim().replace(/\/+$/g, '');
  if (!base) {
    throw new Error('[robots.txt] Missing required SITE_URL environment variable.');
  }
  return ['User-agent: *', 'Allow: /', '', `Sitemap: ${base}/sitemap-index.xml`, ''].join('\n');
}
```
`src/pages/robots.txt.ts`:
```ts
import type { APIRoute } from 'astro';
import { getSiteUrl } from '../lib/env';
import { buildRobotsTxt } from '../lib/robots';

export const GET: APIRoute = () => {
  return new Response(buildRobotsTxt(getSiteUrl()), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
```

- [ ] **Step 5: Sửa `storefront/astro.config.mjs`**

```js
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { loadEnv } from 'vite';

const mode = process.env.NODE_ENV === 'development' ? 'development' : 'production';
const fileEnv = loadEnv(mode, process.cwd(), '');
const siteUrl = (process.env.SITE_URL || fileEnv.SITE_URL || '').trim().replace(/\/+$/g, '');

export default defineConfig({
  output: 'static',
  trailingSlash: 'always',
  site: siteUrl || undefined,
  integrations: [sitemap({ filter: (page) => !page.includes('/catalog.json') })],
});
```
(Lý do dùng `loadEnv`: `process.env.SITE_URL` không thấy `.env` khi chạy local; shell/CI env vẫn ưu tiên.)

- [ ] **Step 6: Thêm script `check` vào `storefront/package.json`**: `"check": "astro check"`.

- [ ] **Step 7: Viết test `storefront/src/lib/env.test.ts` + `storefront/src/lib/robots.test.ts`**

`env.test.ts` (`afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); })`):
- Trim + bỏ `/` cuối: stub `WORKER_API_URL='  https://api.example.test/  '`, `BUILD_API_KEY=' key '`, `SITE_URL=' https://shop.example.test/ '` → `getWorkerApiUrl() === 'https://api.example.test'`, `getBuildApiKey() === 'key'`, `getSiteUrl() === 'https://shop.example.test'`.
- Thiếu env → các helper trả `''` (không throw khi import/gọi).
- **Fail-closed build (Review Focus #2):** stub `WORKER_API_URL=''`, `BUILD_API_KEY=''` → `await expect(fetchAndComputeCatalog()).rejects.toThrow('[catalog] Missing required WORKER_API_URL or BUILD_API_KEY. Refusing to deploy an empty storefront.')`.
- Fetch đúng: stub env hợp lệ, stub `fetch` trả JSON catalog rỗng `{version:1, generated_at:'2026-12-19T00:00:00.000Z', categories:[], products:[]}` → `fetch` được gọi với URL `https://api.example.test/api/build/catalog` và header `x-api-key: key`; kết quả `{generatedAt, categories: [], products: []}`.
- HTTP lỗi: stub `fetch` trả `new Response('err', { status: 500 })` → rejects với `'[catalog] Failed to fetch /api/build/catalog: HTTP 500'`.

`robots.test.ts`:
- `buildRobotsTxt('https://shop.example.test/')` → chuỗi chứa `'Sitemap: https://shop.example.test/sitemap-index.xml'`, dòng đầu là `'User-agent: *'`, có dòng trống trước dòng Sitemap, kết thúc bằng newline.
- `expect(() => buildRobotsTxt('')).toThrow('[robots.txt] Missing required SITE_URL environment variable.')`.
- `expect(() => buildRobotsTxt('   ')).toThrow(...)` (chỉ khoảng trắng cũng fail-closed).

- [ ] **Step 8: Verify (check + test + build + sitemap/robots)**

```bash
cd storefront
npm run check        # 0 errors (1 hint execCommand)
npm test             # pass
node --input-type=commonjs -e "require('node:http').createServer((q,s)=>{s.setHeader('content-type','application/json');s.end(JSON.stringify({version:1,generated_at:new Date().toISOString(),categories:[],products:[]}))}).listen(8799,'127.0.0.1')" &
MOCK_PID=$!; sleep 1
rm -rf dist && WORKER_API_URL=http://127.0.0.1:8799 BUILD_API_KEY=test SITE_URL=https://shop.example.test npm run build
kill $MOCK_PID
ls dist/robots.txt dist/sitemap-index.xml dist/sitemap-0.xml
cat dist/robots.txt                                   # có "Sitemap: https://shop.example.test/sitemap-index.xml"
grep -c "catalog.json" dist/sitemap-0.xml             # 0
grep -c "<loc>https://shop.example.test/</loc>" dist/sitemap-0.xml   # >= 1
# fail-closed thật ở mức build:
rm -rf dist && BUILD_API_KEY= WORKER_API_URL=http://127.0.0.1:8799 SITE_URL=https://shop.example.test npm run build   # exit khác 0, log chứa "Refusing to deploy an empty storefront"
```

- [ ] **Step 9: Commit**

```bash
git add storefront/src/env.d.ts storefront/src/lib/env.ts storefront/src/lib/env.test.ts storefront/src/lib/robots.ts storefront/src/lib/robots.test.ts storefront/src/lib/catalog.ts storefront/src/layouts/BaseLayout.astro storefront/src/pages/robots.txt.ts storefront/astro.config.mjs storefront/package.json
git commit -m "feat(storefront): add env typing, sitemap and robots"
```

---

### Task 7: Thuộc tính kích thước ảnh (storefront)

**Files:**
- Modify: `storefront/src/components/ProductCard.astro:18`, `storefront/src/pages/san-pham/[slug].astro:61,71`

**Interfaces:**
- Consumes: —
- Produces: markup ảnh có `width`/`height`/`decoding`/`fetchpriority` (Task 10 `ci-assert.mjs seeded` khẳng định).

- [ ] **Step 1: Sửa `ProductCard.astro`**

```astro
<img src={product.coverUrl} alt={product.name} width="400" height="400" loading="lazy" decoding="async" />
```

- [ ] **Step 2: Sửa `[slug].astro`**

Ảnh chính:
```astro
<img id="main-image" src={initialImage} alt={product.name} class="main-image" width="840" height="840" fetchpriority="high" decoding="async" />
```
Thumbnail (trong `gallery.map`):
```astro
<img src={url} alt={`${product.name} - ảnh ${idx + 1}`} width="64" height="64" loading="lazy" decoding="async" />
```
Không sửa CSS (`global.css` đã có `aspect-ratio`/`object-fit`).

- [ ] **Step 3: Verify**

Chạy mock 1 sản phẩm + build (đoạn dưới), rồi grep thuộc tính trong HTML build ra:
```bash
node --input-type=commonjs -e "const c={version:1,generated_at:new Date().toISOString(),categories:[],products:[{id:'p1',slug:'ao-thun',name:'Áo thun',category_id:null,base_price:100000,original_price:null,description:'',status:'active',sort_order:0,updated_at:new Date().toISOString(),images:[{id:'i1',r2_key:'products/a.jpg',url:'https://media.example.test/products/a.jpg',sort_order:0},{id:'i2',r2_key:'products/b.jpg',url:'https://media.example.test/products/b.jpg',sort_order:1}],specs:[],variants:[]}]};require('node:http').createServer((q,s)=>{s.setHeader('content-type','application/json');s.end(JSON.stringify(c))}).listen(8800,'127.0.0.1')" &
MOCK_PID=$!; sleep 1
cd storefront && rm -rf dist && WORKER_API_URL=http://127.0.0.1:8800 BUILD_API_KEY=k SITE_URL=https://shop.example.test npm run build; kill $MOCK_PID
grep -o 'width="400"' dist/index.html | head -1
grep -o 'height="400"' dist/index.html | head -1
grep -o 'loading="lazy"' dist/index.html | head -1
grep -o 'decoding="async"' dist/index.html | head -1
grep -o 'width="840"' dist/san-pham/ao-thun/index.html | head -1
grep -o 'height="840"' dist/san-pham/ao-thun/index.html | head -1
grep -o 'fetchpriority="high"' dist/san-pham/ao-thun/index.html | head -1
grep -o 'width="64"' dist/san-pham/ao-thun/index.html | head -1
grep -o 'height="64"' dist/san-pham/ao-thun/index.html | head -1
npm run check   # 0 errors
```
Expected: mỗi grep in ít nhất 1 dòng (không phụ thuộc thứ tự thuộc tính trong output).

- [ ] **Step 4: Commit**

```bash
git add storefront/src/components/ProductCard.astro "storefront/src/pages/san-pham/[slug].astro"
git commit -m "feat(storefront): image dimension attributes"
```

---

### Task 8: Trợ năng (a11y) cho Admin UI

**Files:**
- Modify: `worker/public/admin/index.html`, `worker/public/admin/app.js`

**Interfaces:**
- Consumes: —
- Produces: markup ARIA + hành vi Escape/focus trong `app.js` (`handleEscape()`, refs `productNameInput`, `previewCloseBtn`).

- [ ] **Step 1: Sửa `worker/public/admin/index.html`**

- Toast (dòng 13): thêm `role="status"` và `:aria-live="toast.type === 'error' ? 'assertive' : 'polite'"`.
- Lỗi đăng nhập (dòng 45): thêm `role="alert"`.
- `<body>` (dòng 11): thêm `@keydown.escape.window="handleEscape()"`.
- Tabs (dòng 103–110): `<nav class="tabs" role="tablist" aria-label="Khu vực quản trị">`; nút sản phẩm: `id="tab-products" role="tab" aria-controls="panel-products" :aria-selected="(tab === 'products').toString()"`; nút danh mục: `id="tab-categories" role="tab" aria-controls="panel-categories" :aria-selected="(tab === 'categories').toString()"`. Hai `<main class="container">` (dòng 113, 171): thêm `id="panel-products" role="tabpanel" aria-labelledby="tab-products"` và `id="panel-categories" role="tabpanel" aria-labelledby="tab-categories"`.
- Modal sản phẩm (dòng 219–223): trên `<div class="modal modal-lg">` thêm `role="dialog" aria-modal="true" aria-labelledby="product-modal-title"`; `<h2>` (dòng 222) thêm `id="product-modal-title"`; nút ✕ (dòng 223) thêm `aria-label="Đóng"`; ô tên sản phẩm (dòng 229) thêm `x-ref="productNameInput"`.
- Modal xem trước (dòng 369–373): trên `<div class="modal">` thêm `role="dialog" aria-modal="true" aria-labelledby="preview-modal-title"`; `<h2>` (dòng 372) thêm `id="preview-modal-title"`; nút ✕ (dòng 373) thêm `aria-label="Đóng"` và `x-ref="previewCloseBtn"`.
- Nút icon:
  - dòng 291 btn ↑: thêm `aria-label="Đưa lên"` (giữ `title="Đưa lên"`).
  - dòng 292 btn ↓: thêm `aria-label="Đưa xuống"` (giữ `title="Đưa xuống"`).
  - dòng 293 btn ✕ gỡ ảnh: thêm `aria-label="Gỡ ảnh"` (giữ `title="Gỡ ảnh"`).
  - dòng 337 btn ✕ xóa biến thể: thêm `aria-label="Xóa biến thể"` (giữ `title="Xóa biến thể"`).
  - dòng 352 btn ✕ xóa thông số: thêm `aria-label="Xóa thông số"` (thêm `title="Xóa thông số"` nếu chưa có).

- [ ] **Step 2: Sửa `worker/public/admin/app.js`**

- `openNewProduct()`: sau `this.productModalOpen = true;` thêm `this.$nextTick(() => this.$refs.productNameInput?.focus());`.
- `openEditProduct(p)`: sau `this.productModalOpen = true;` thêm `this.$nextTick(() => this.$refs.productNameInput?.focus());`.
- `openPreview(item)`: sau `this.previewModalOpen = true;` thêm `this.$nextTick(() => this.$refs.previewCloseBtn?.focus());`.
- Thêm method mới (cạnh `closeProductModal`):
  ```js
  handleEscape() {
    if (!this.authenticated) return;
    if (this.previewModalOpen) {
      this.previewModalOpen = false;
      return;
    }
    if (this.productModalOpen) {
      this.closeProductModal();
    }
  },
  ```
- Không làm focus trap (non-goal). Không đổi logic nghiệp vụ khác.

- [ ] **Step 3: Verify**

```bash
cd worker/public/admin
grep -c 'role="status"' index.html            # 1
grep -c 'aria-live' index.html                # >= 1
grep -c 'role="alert"' index.html             # 1
grep -c 'role="tablist"' index.html           # 1
grep -c 'role="tab"' index.html               # >= 2
grep -c 'role="tabpanel"' index.html          # 2
grep -c 'aria-selected' index.html            # >= 2
grep -c 'role="dialog"' index.html            # 2
grep -c 'aria-modal="true"' index.html        # 2
grep -c 'aria-label="' index.html             # >= 6
grep -c 'handleEscape' app.js                 # >= 1
grep -c 'productNameInput' app.js             # >= 2
grep -c 'previewCloseBtn' app.js              # >= 1
cd D:/static-shop-cms && npm run lint         # exit 0
```
Ngoài ra kiểm tra thủ công bằng trình duyệt nếu có (`cd worker && npm run dev` → `/admin/`): mở modal Sản phẩm → focus nằm ở ô "Tên sản phẩm"; nhấn `Escape` → modal đóng (có confirm nếu form bẩn); mở Xem trước → `Escape` chỉ đóng modal xem trước. Không chặn commit nếu không có trình duyệt, nhưng ghi rõ đã/không kiểm tra thủ công trong báo cáo.

- [ ] **Step 4: Commit**

```bash
git add worker/public/admin/index.html worker/public/admin/app.js
git commit -m "feat(admin): accessibility improvements"
```

---

### Task 9: Restore drill + seed fixture + cập nhật `docs/backup-restore.md`

**Files:**
- Create: `worker/scripts/restore-drill.mjs`, `worker/test/fixtures/seed.sql`
- Modify: `worker/package.json` (script `restore:drill`), `docs/backup-restore.md`

**Interfaces:**
- Consumes: `worker/migrations/` (Task 3), `wrangler ^4.176.0` (Task 2).
- Produces: `npm run restore:drill` (flags `--keep`); `worker/test/fixtures/seed.sql` (Task 10 integration dùng lại).

- [ ] **Step 1: Tạo `worker/test/fixtures/seed.sql`**

Insert dữ liệu mẫu (dùng chung cho integration + drill):
- `categories`: `('cat-ao','Áo','ao',0)`, `('cat-phu-kien','Phụ kiện','phu-kien',1)`.
- `products`:
  - `('prod-ao-thun','ao-thun','Áo thun cotton','cat-ao',150000,200000,'Áo thun cotton 100%, form rộng.','active',0)`
  - `('prod-mu','mu-luoi-trai','Mũ lưỡi trai','cat-phu-kien',90000,NULL,'Mũ vải kaki.','active',1)`
  - `('prod-an','san-pham-an','Sản phẩm ẩn',NULL,50000,NULL,'Không hiển thị.','hidden',2)`
- `product_images`: `('img-ao-1','prod-ao-thun','products/seed-ao-1.jpg','https://media.example.test/products/seed-ao-1.jpg',0)`, `('img-ao-2','prod-ao-thun','products/seed-ao-2.jpg','https://media.example.test/products/seed-ao-2.jpg',1)`, `('img-mu-1','prod-mu','products/seed-mu-1.jpg','https://media.example.test/products/seed-mu-1.jpg',0)`.
- `product_specs`: `('spec-ao-1','prod-ao-thun','Chất liệu','Cotton 100%',0)`.
- `product_variants`: `('var-ao-do-m','prod-ao-thun','Đỏ - M',150000,200000,NULL,NULL,'active',0)`, `('var-ao-xanh-l','prod-ao-thun','Xanh - L',140000,200000,NULL,NULL,'active',1)`, `('var-mu-den','prod-mu','Đen',90000,NULL,NULL,NULL,'out_of_stock',0)`.
- `publish_snapshots`: một dòng `id='current'`, `published_revision=0`, `published_at='2026-12-19T00:00:00.000Z'`, `deploy_status='idle'`, `deploy_error=NULL`, `deploy_triggered_at=NULL`, `payload_json` = JSON **một dòng** dưới đây (đúng bằng dữ liệu 2 sản phẩm không hidden + 2 category + images/specs/variants ở trên, không có `product_id` trong các mảng con của snapshot):

```json
{"version":1,"generated_at":"2026-12-19T00:00:00.000Z","categories":[{"id":"cat-ao","name":"Áo","slug":"ao","sort_order":0},{"id":"cat-phu-kien","name":"Phụ kiện","slug":"phu-kien","sort_order":1}],"products":[{"id":"prod-ao-thun","slug":"ao-thun","name":"Áo thun cotton","category_id":"cat-ao","base_price":150000,"original_price":200000,"description":"Áo thun cotton 100%, form rộng.","status":"active","sort_order":0,"updated_at":"2026-12-19T00:00:00.000Z","images":[{"id":"img-ao-1","r2_key":"products/seed-ao-1.jpg","url":"https://media.example.test/products/seed-ao-1.jpg","sort_order":0},{"id":"img-ao-2","r2_key":"products/seed-ao-2.jpg","url":"https://media.example.test/products/seed-ao-2.jpg","sort_order":1}],"specs":[{"label":"Chất liệu","value":"Cotton 100%","sort_order":0}],"variants":[{"id":"var-ao-do-m","name":"Đỏ - M","price":150000,"original_price":200000,"r2_key":null,"image_url":null,"status":"active","sort_order":0},{"id":"var-ao-xanh-l","name":"Xanh - L","price":140000,"original_price":200000,"r2_key":null,"image_url":null,"status":"active","sort_order":1}]},{"id":"prod-mu","slug":"mu-luoi-trai","name":"Mũ lưỡi trai","category_id":"cat-phu-kien","base_price":90000,"original_price":null,"description":"Mũ vải kaki.","status":"active","sort_order":1,"updated_at":"2026-12-19T00:00:00.000Z","images":[{"id":"img-mu-1","r2_key":"products/seed-mu-1.jpg","url":"https://media.example.test/products/seed-mu-1.jpg","sort_order":0}],"specs":[],"variants":[{"id":"var-mu-den","name":"Đen","price":90000,"original_price":null,"r2_key":null,"image_url":null,"status":"out_of_stock","sort_order":0}]}]}
```
Chèn bằng một câu `INSERT INTO publish_snapshots (id, payload_json, published_revision, published_at, deploy_status, deploy_error, deploy_triggered_at) VALUES ('current', '<json>', 0, '2026-12-19T00:00:00.000Z', 'idle', NULL, NULL);` (JSON dùng nháy kép, không chứa nháy đơn).

- [ ] **Step 2: Tạo `worker/scripts/restore-drill.mjs`**

Chạy từ `worker/` (`npm run restore:drill`) hoặc bất kỳ đâu (resolve theo `import.meta.dirname`). Dùng `node:fs`, `node:path`, `node:os`, `node:child_process` (`spawnSync`), `NODE = process.execPath`, `WRANGLER_BIN = path.resolve(workerDir, 'node_modules/wrangler/bin/wrangler.js')`, `DB_NAME = 'shop-cms-db'`.
Hành vi:
1. Parse cờ `--keep` (các cờ khác → in hướng dẫn, exit 1). Tạo thư mục tạm `fs.mkdtempSync(path.join(os.tmpdir(), 'static-shop-restore-drill-'))`; tạo `A/` và `B/`.
2. Trong mỗi thư mục A, B ghi `wrangler.toml` tối giản:
   ```toml
   name = "restore-drill"
   main = "index.js"
   compatibility_date = "2026-08-01"

   [[d1_databases]]
   binding = "DB"
   database_name = "shop-cms-db"
   database_id = "00000000-0000-0000-0000-000000000000"
   ```
   và `index.js` chứa `export default { fetch() { return new Response('ok'); } };`. Copy toàn bộ `worker/migrations/` vào `A/migrations/`.
3. Helper `runWrangler(dir, args)`: `spawnSync(NODE, [WRANGLER_BIN, ...args, '--cwd', dir], { encoding: 'utf8' })`; nếu `status !== 0` → in stdout/stderr và throw (exit 1). **Luôn truyền đường dẫn tuyệt đối** cho `--file`/`--output` (vì chúng resolve tương đối theo `--cwd`).
4. Bước A:
   - `runWrangler(A, ['d1', 'migrations', 'apply', DB_NAME, '--local', '-y'])`
   - `runWrangler(A, ['d1', 'execute', DB_NAME, '--local', `--file=${path.join(workerDir, 'test/fixtures/seed.sql')}`])`
   - `runWrangler(A, ['d1', 'export', DB_NAME, '--local', `--output=${path.join(tmpDir, 'backup.sql')}`])`
5. Bước B (**DB trống, KHÔNG apply migrations**):
   - `runWrangler(B, ['d1', 'execute', DB_NAME, '--local', `--file=${path.join(tmpDir, 'backup.sql')}`])`
6. So sánh A vs B bằng `d1 execute ... --local --json --command=<sql>`:
   - Đếm dòng: `SELECT 'categories' AS t, COUNT(*) AS c FROM categories UNION ALL SELECT 'products', COUNT(*) FROM products UNION ALL SELECT 'product_images', COUNT(*) FROM product_images UNION ALL SELECT 'product_specs', COUNT(*) FROM product_specs UNION ALL SELECT 'product_variants', COUNT(*) FROM product_variants UNION ALL SELECT 'publish_snapshots', COUNT(*) FROM publish_snapshots UNION ALL SELECT 'meta', COUNT(*) FROM meta UNION ALL SELECT 'd1_migrations', COUNT(*) FROM d1_migrations ORDER BY t` → `JSON.parse(stdout)[0].results`.
   - `meta`: `SELECT key, value FROM meta ORDER BY key` → `results`.
   - Deep-compare 2 kết quả A/B (dùng `JSON.stringify`). Lệch → in bảng khác biệt, exit 1. In bảng tóm tắt số dòng khi pass.
7. `finally`: nếu không `--keep` thì `fs.rmSync(tmpDir, { recursive: true, force: true })`; nếu `--keep` in đường dẫn giữ lại. Luôn exit 0 chỉ khi mọi bước trên thành công.

- [ ] **Step 3: Thêm script vào `worker/package.json`**: `"restore:drill": "node scripts/restore-drill.mjs"`.

- [ ] **Step 4: Cập nhật `docs/backup-restore.md`**

- Giữ mục 1 "Sao lưu D1" (nhấn mạnh export mặc định là **export đầy đủ**: schema + data + `d1_migrations`).
- Viết lại mục 2 "Khôi phục D1":
  1. Tạo **D1 database trống mới** (hoặc DB đã xóa toàn bộ bảng, kể cả `d1_migrations`).
  2. `cd worker && npx wrangler d1 execute shop-cms-db --remote --file=./backup-YYYYMMDD.sql` (trỏ đúng DB đích nếu là DB mới).
  3. Không chạy `d1 migrations apply` trước khi import — export đầy đủ đã chứa bảng `d1_migrations` và schema.
  4. Cập nhật `database_id` trong `wrangler.toml` nếu dùng DB mới.
  5. Vào Admin → **Xuất bản** để storefront rebuild theo dữ liệu khôi phục.
  - **Cảnh báo (đã kiểm chứng trên wrangler 4.176.0):** không thể import export đầy đủ vào DB đã migrate → `UNIQUE constraint failed: d1_migrations.id`; export `--table` vẫn chứa `CREATE TABLE` (không `IF NOT EXISTS`) → `table ... already exists`; `--no-schema` vẫn chèn `d1_migrations` → UNIQUE. Không có cờ nào tránh được xung đột — **phải dùng DB trống**.
- Thêm mục "Diễn tập khôi phục": `cd worker && npm run restore:drill` (flags `--keep`), mô tả các bước A/B ở trên, kết quả mong đợi (exit 0, bảng số dòng khớp), và khi nào chạy (trước khi thay đổi lớn, định kỳ, CI job integration).
- Giữ mục 3, 4.

- [ ] **Step 5: Verify**

```bash
cd worker
npm run restore:drill; echo "EXIT=$?"        # EXIT=0; in bảng số dòng A/B khớp (rows: categories 2, products 3, product_images 3, product_specs 1, product_variants 3, publish_snapshots 1, meta 5, d1_migrations 1)
npm run restore:drill -- --keep              # exit 0 + in đường dẫn tạm; kiểm tra thư mục tồn tại rồi xóa tay
# kiểm tra nhánh lỗi: sửa tạm fixture thành SQL lỗi rồi khôi phục
cp test/fixtures/seed.sql /tmp/seed.sql.bak
echo "INSERT INTO khong_ton_tai VALUES (1);" >> test/fixtures/seed.sql
npm run restore:drill; echo "EXIT=$?"        # EXIT khác 0 (wrangler exit 1 được bắt)
cp /tmp/seed.sql.bak test/fixtures/seed.sql && rm /tmp/seed.sql.bak
```

- [ ] **Step 6: Commit**

```bash
git add worker/scripts/restore-drill.mjs worker/test/fixtures/seed.sql worker/package.json docs/backup-restore.md
git commit -m "feat(worker): add restore drill script and fixtures"
```

---

### Task 10: CI workflows + script integration local/CI

**Files:**
- Create: `.github/workflows/ci.yml`, `.github/workflows/release-check.yml`, `scripts/ci-assert.mjs`, `scripts/release-check.mjs`, `scripts/integration.sh`
- Modify: `package.json` (gốc — thêm script `"integration": "bash scripts/integration.sh"`)

**Interfaces:**
- Consumes: `worker/test/fixtures/seed.sql`, `worker/migrations/`, `npm run restore:drill` (Task 9), `npm run check`/`test` (Task 5–6), image attributes (Task 7), lockfiles (Task 1–2).
- Produces: `node scripts/ci-assert.mjs <empty|seeded> <distDir>`; `bash scripts/integration.sh`; `node scripts/release-check.mjs <vX.Y.Z>`; 2 workflow.

- [ ] **Step 1: Tạo `scripts/release-check.mjs`**

Hợp đồng: `node scripts/release-check.mjs [tag]`; tag mặc định `process.env.GITHUB_REF_NAME`. Kiểm tra:
- tag khớp `/^v\d+\.\d+\.\d+$/`; version = tag bỏ `v`.
- `worker/package.json`, `storefront/package.json`, `scripts/package.json` đều có `version === version` (đọc từ gốc repo theo `import.meta.dirname`). Nếu 3 version không bằng nhau → fail.
- `CHANGELOG.md` có dòng khớp `^## \[<version>\] - \d{4}-\d{2}-\d{2}$` (multiline).
Pass: in `release-check OK: v<version>`, exit 0. Fail: in từng lỗi ra stderr, exit 1.

- [ ] **Step 2: Tạo `scripts/ci-assert.mjs`**

Hợp đồng: `node scripts/ci-assert.mjs <empty|seeded> <distDir>`. Dùng `node:fs`/`node:path`; fail in rõ assertion sai + exit 1; pass in `ci-assert OK: <mode>` + exit 0.
- mode `empty`:
  - `index.html` tồn tại; `catalog.json` tồn tại, `products` là `[]`, `categories` là `[]`.
  - Không có file nào dưới `san-pham/` (thư mục không tồn tại hoặc rỗng).
  - `robots.txt` tồn tại, khớp dòng `^Sitemap: https?://\S+/sitemap-index\.xml$` (multiline).
  - `sitemap-index.xml` và `sitemap-0.xml` tồn tại; `sitemap-0.xml` **không** chứa `/san-pham/` và có chứa `https://shop.example.test/` (SITE_URL truyền trong integration).
- mode `seeded`:
  - `san-pham/ao-thun/index.html` tồn tại, chứa `'Áo thun cotton'`, chứa lần lượt các chuỗi `width="840"`, `height="840"`, `fetchpriority="high"`, `decoding="async"`.
  - `san-pham/mu-luoi-trai/index.html` tồn tại; `san-pham/san-pham-an` **không** tồn tại.
  - `index.html` chứa lần lượt `width="400"`, `height="400"`, `loading="lazy"`, `decoding="async"`.
  - `catalog.json` có `products` gồm `ao-thun` với `displayMinPrice === 140000`, `maxDiscountPct === 30`, `effectiveOutOfStock === false`, `coverUrl === 'https://media.example.test/products/seed-ao-1.jpg'`; và `mu-luoi-trai` với `displayMinPrice === 90000`, `effectiveOutOfStock === true`, `maxDiscountPct === 0`; không chứa `san-pham-an`.
  - `sitemap-0.xml` chứa `https://shop.example.test/san-pham/ao-thun/` và không chứa `catalog.json`.
  - `robots.txt` tồn tại như mode empty.

- [ ] **Step 3: Tạo `scripts/integration.sh`** (LF, `set -euo pipefail`, resolve `ROOT` từ `BASH_SOURCE`; chạy được trên Ubuntu CI và Git Bash Windows)

Luồng:
1. `STORE=$ROOT/storefront`, `WORKER=$ROOT/worker`, `LOG=$ROOT/wrangler-integration.log`.
2. Bảo vệ cấu hình local (script sẽ ghi đè `wrangler.toml` + `.dev.vars` + `.env`): nếu tồn tại `$WORKER/wrangler.toml`, `$WORKER/.dev.vars`, `$STORE/.env` thì `mv -f` sang `*.integration-bak`; trap EXIT: kill wrangler pid (nếu có), `rm -f "$LOG" "$ROOT/storefront-fail.log"`, và khôi phục ngược các file `*.integration-bak` về tên gốc (xóa `wrangler.toml`/`.dev.vars` mới nếu trước đó không có).
3. Trong `$WORKER`: `cp wrangler.toml.example wrangler.toml`; ghi `.dev.vars` (overwrite):
   ```text
   TOTP_SECRETS=JBSWY3DPEHPK3PXP
   JWT_SECRET=integration-jwt-secret-at-least-32-characters-long
   BUILD_API_KEY=integration-build-key
   ADMIN_ORIGIN=http://127.0.0.1:8787
   R2_PUBLIC_URL=http://127.0.0.1:8787/r2-local
   LOG_LEVEL=debug
   ```
   `rm -rf .wrangler/state`; `npx wrangler d1 migrations apply shop-cms-db --local -y`.
4. `npx wrangler dev --local --port 8787 > "$LOG" 2>&1 &`; `WRANGLER_PID=$!`; poll `curl -sf http://127.0.0.1:8787/api/health` tối đa 60 lần, mỗi lần `sleep 1`; hết 60 lần → in `$LOG`, exit 1.
5. Trong `$STORE`, export `WORKER_API_URL=http://127.0.0.1:8787`, `SITE_URL=https://shop.example.test`.
6. **Fail-closed build:** `rm -rf dist`; `set +e; env -u BUILD_API_KEY npm run build > "$ROOT/storefront-fail.log" 2>&1; code=$?; set -e`; nếu `code -eq 0` → lỗi; `grep -q "Refusing to deploy an empty storefront" "$ROOT/storefront-fail.log"`.
7. **Empty catalog:** `export BUILD_API_KEY=integration-build-key`; `rm -rf dist && npm run build`; `node "$ROOT/scripts/ci-assert.mjs" empty "$STORE/dist"`.
8. **Seed:** `cd "$WORKER" && npx wrangler d1 execute shop-cms-db --local --file=test/fixtures/seed.sql`.
9. **Seeded build:** `cd "$STORE" && rm -rf dist && npm run build`; `node "$ROOT/scripts/ci-assert.mjs" seeded "$STORE/dist"`.
10. **Restore drill:** `cd "$WORKER" && npm run restore:drill`.
11. Trap dọn dẹp. In `integration OK`.

- [ ] **Step 4: Tạo `.github/workflows/ci.yml`**

```yaml
name: CI

on:
  push:
  pull_request:
  workflow_dispatch:

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
          cache-dependency-path: package-lock.json
      - run: npm ci
      - run: npm run lint
      - run: npm run format:check

  worker:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: worker
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
          cache-dependency-path: worker/package-lock.json
      - run: npm ci
      - run: npm run typecheck
      - run: npm test

  storefront:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: storefront
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
          cache-dependency-path: storefront/package-lock.json
      - run: npm ci
      - run: npm run check
      - run: npm test

  integration:
    needs: [lint, worker, storefront]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: npm
          cache-dependency-path: |
            worker/package-lock.json
            storefront/package-lock.json
      - run: npm ci
        working-directory: worker
      - run: npm ci
        working-directory: storefront
      - run: bash scripts/integration.sh
      - if: failure()
        run: cat wrangler-integration.log || true
```
Ghi chú: nếu runner không có sẵn `curl` (ubuntu-latest luôn có) thì dùng `node -e` trong script; giữ `curl`.

- [ ] **Step 5: Tạo `.github/workflows/release-check.yml`**

```yaml
name: Release Check

on:
  push:
    tags:
      - 'v*'

jobs:
  release-check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
      - run: node scripts/release-check.mjs
```

- [ ] **Step 6: Thêm script `"integration": "bash scripts/integration.sh"` vào `package.json` gốc** (đặt sau `"format:check"`).

- [ ] **Step 7: Verify**

```bash
# release-check pass/fail:
node scripts/release-check.mjs v0.1.1     # exit 0 (package đang 0.1.1, CHANGELOG có [0.1.1])
node scripts/release-check.mjs v0.1.0     # exit 1 (lệch version package)
node scripts/release-check.mjs v9.9.9     # exit 1 (thiếu heading CHANGELOG)
# integration chạy thật local (Git Bash trên Windows hoặc Ubuntu):
node --version                             # >= 22
npm run integration; echo "EXIT=$?"        # EXIT=0, in "integration OK"
# dọn file tạm mà script tạo ra nếu còn (script tự dọn; kiểm tra):
git status --short                         # không thấy wrangler.toml/.dev.vars (gitignored), không có dist
```
(Lưu ý: `npm ci` phải chạy được ở root + worker + storefront trước khi integration chạy; CI làm việc đó.)

- [ ] **Step 8: Commit**

```bash
git add .github/workflows/ci.yml .github/workflows/release-check.yml scripts/ci-assert.mjs scripts/release-check.mjs scripts/integration.sh package.json
git commit -m "feat(ci): add lint/test/build/integration workflows"
```

---

### Task 11: Cập nhật tài liệu (release, setup, architecture, troubleshooting, README, DECISIONS, CHANGELOG)

**Files:**
- Create: `docs/release.md`
- Modify: `docs/setup.md`, `docs/architecture.md`, `docs/troubleshooting.md`, `README.md`, `DECISIONS.md`, `CHANGELOG.md`

**Interfaces:**
- Consumes: mọi thay đổi Task 1–10.
- Produces: tài liệu + mục CHANGELOG `## [0.2.0] - 2026-12-19` (Task 13 release script yêu cầu heading này).

- [ ] **Step 1: Tạo `docs/release.md`** (tiếng Việt) gồm:
  1. Điều kiện trước release: Node ≥ 22, `npm ci` ở 4 thư mục, `npm run lint`, `npm run format:check`, worker `typecheck` + `test`, storefront `check` + `test`, `npm run integration`, `npm run restore:drill`.
  2. Quy trình: cập nhật `CHANGELOG.md` (heading `## [X.Y.Z] - YYYY-MM-DD`) → commit → chạy `npm run release -- X.Y.Z` (script kiểm tra branch `main`, worktree sạch, CHANGELOG, tag chưa tồn tại; bump 3 package.json + lockfile; commit `chore(release): vX.Y.Z`; tạo annotated tag; in lệnh push) → `git push origin main && git push origin vX.Y.Z` → workflow Release Check chạy.
  3. Deploy Worker: `cd worker && npm ci && npm run db:migrate:remote && npm run deploy`; deploy Pages: `cd storefront && npm ci && npm run build` (hoặc để Pages build với `WORKER_API_URL`, `BUILD_API_KEY` secret, `SITE_URL`, `NODE_VERSION=22`); deploy bằng nút Retry/Deploy Hook trong Admin.
  4. Smoke test sau deploy: `/api/health`, `/admin/` redirect 302, đăng nhập TOTP, tạo/sửa sản phẩm, **Xuất bản**, mở storefront (trang chủ, `/san-pham/<slug>/`, `/catalog.json`, `/robots.txt`, `/sitemap-index.xml`), kiểm tra ảnh có `width`/`height`.
  5. Rollback: Worker — checkout tag trước (`git checkout vX.(Y-1).(Z)` hoặc commit trước) rồi `npm ci && npm run deploy`; Pages — rollback về deployment trước trong dashboard Cloudflare (hoặc revert commit + deploy lại); dữ liệu — dùng quy trình `docs/backup-restore.md` (export đầy đủ → DB trống mới). Ghi rõ: migration đã chạy không tự rollback; vì vậy migration chỉ thêm (additive) khi có thể.
  6. Lệnh local tương đương CI: `npm run integration` và `bash scripts/integration.sh`.

- [ ] **Step 2: Cập nhật `docs/setup.md`**: thêm đầu tài liệu yêu cầu Node 22 (`.nvmrc`), dùng `npm ci` (có lockfile), thêm bước kiểm tra local (`worker: npm test`, `storefront: npm run check && npm test`, `npm run integration`), thêm `NODE_VERSION=22` cho Cloudflare Pages (ghi chú), thêm link `docs/release.md` và `docs/backup-restore.md` (diễn tập). Giữ các bước Cloudflare/D1/R2/secrets hiện có.

- [ ] **Step 3: Cập nhật `docs/architecture.md`**: thêm mục "Kiểm thử & CI" — worker test bằng `@cloudflare/vitest-plugin` (workerd + D1 thật, dùng `migrations/`, `resetDb()` re-apply migrations mỗi test), storefront test Vitest cho `catalog.ts` + `astro check`, `scripts/integration.sh` mô phỏng lần chạy đầu (migrations → worker dev → build storefront rỗng rồi có seed → restore drill), `ci.yml` 4 job + `release-check.yml`. Sửa luồng dữ liệu: không cần sửa sơ đồ.

- [ ] **Step 4: Cập nhật `docs/troubleshooting.md`**: thêm mục:
  - Build storefront báo `[catalog] Missing required WORKER_API_URL or BUILD_API_KEY...` / `[BaseLayout] Missing required SITE_URL...` / `[robots.txt] Missing required SITE_URL...` → kiểm tra env trên Cloudflare Pages (và `NODE_VERSION=22`); không có fallback, cố ý fail-closed.
  - Restore backup vào D1 báo `UNIQUE constraint failed: d1_migrations.id` hoặc `table ... already exists` → đang import export đầy đủ vào DB đã migrate; phải dùng DB trống mới (xem `docs/backup-restore.md`).
  - Sitemap không được tạo (`[@astrojs/sitemap] The Sitemap integration requires the site astro.config option. Skipping.`) → thiếu `SITE_URL` khi build (shell env hoặc `.env`).
  - `restore:drill` fail → đọc output bảng lệch; chạy `--keep` để giữ thư mục tạm; kiểm tra wrangler 4 + migrations.

- [ ] **Step 5: Cập nhật `README.md`**: cây thư mục thêm `.github/`, `worker/migrations/`, `worker/test/`, `worker/scripts/`, `docs/release.md`; mục "Chạy thử local" dùng `npm ci` (hoặc `npm install`) + `npm run db:migrate:local` + `npm run restore:drill`; thêm mục "Kiểm thử" (`worker: npm test`, `storefront: npm run check && npm test`, root `npm run lint`, `npm run format:check`, `npm run integration`); danh sách tài liệu thêm `[Quy trình phát hành](docs/release.md)`; ghi chú Node ≥ 22.

- [ ] **Step 6: Cập nhật `DECISIONS.md`**: thêm mục `## 6. Gia cố kỹ nghệ (v0.2.0)` bảng các quyết định: lockfile + `npm ci`; test Worker vitest-plugin workerd/D1 (và `resetDb()` vì plugin không isolate + `reset()` xóa schema); `vitest ^4.1.0` (vitest 5 tùy chọn nâng sau); root dev-tooling, không workspace; ESLint 10 + Prettier (không dùng `eslint-plugin-jsx-a11y` 6.x vì peer ESLint 9; nếu cần a11y JSX dùng `eslint-plugin-jsx-a11y-x`); migrations `NNNN_mo_ta.sql`, không sửa migration đã phát hành; restore drill = export đầy đủ → DB trống, không import vào DB đã migrate; env storefront `import.meta.env` + `loadEnv` trong config cho `.env`; ảnh chỉ thêm thuộc tính (không resize/lưu DB); a11y admin không focus trap (non-goal); release bằng `scripts/release.mjs` (không tự push). Sửa mục §5 nếu cần ghi thêm `restore:drill` và `release`.

- [ ] **Step 7: Cập nhật `CHANGELOG.md`** — thêm ngay trên `## [0.1.1] - 2026-12-19` mục:
  ```markdown
  ## [0.2.0] - 2026-12-19

  ### Added
  - ...

  ### Changed
  - ...

  ### Fixed
  - ...
  ```
  Liệt kê đủ các thay đổi Task 1–10 (root tooling/lockfile/LICENSE/SECURITY/EditorConfig→gitattributes/nvmrc; nâng wrangler 4, workers-types 5, Hono 5, Astro 7, TS ghim 5.9.3; D1 migrations thay `schema.sql`; worker vitest suite + storefront catalog tests; env types + `astro check` + sitemap + robots.txt; thuộc tính ảnh; a11y admin; restore drill; CI 4 job + release-check; docs release). Không sửa các mục `0.1.x` cũ.

- [ ] **Step 8: Verify**

```bash
grep -n "^## \[0.2.0\] - 2026-12-19$" CHANGELOG.md     # 1 dòng
node scripts/release-check.mjs v0.2.0                  # exit 0 (CHANGELOG OK; version package còn 0.1.1 nên FAIL — chỉ heading được kiểm)
```
Lưu ý: `release-check.mjs v0.2.0` sẽ fail ở bước so version (packages vẫn 0.1.1 cho tới Task 13) — kỳ vọng exit 1 với thông báo version lệch; điều cần xác nhận ở task này là heading CHANGELOG tồn tại:
```bash
grep -c "^## \[0\.2\.0\] - 2026-12-19$" CHANGELOG.md    # 1
grep -rn "schema\.sql\|db:init" --include="*.md" . --exclude-dir=node_modules --exclude-dir=.git --exclude=CHANGELOG.md --exclude-dir=superpowers   # không có kết quả
```

- [ ] **Step 9: Commit**

```bash
git add docs/release.md docs/setup.md docs/architecture.md docs/troubleshooting.md README.md DECISIONS.md CHANGELOG.md
git commit -m "docs: update guides for migrations, drill and release"
```

---

### Task 12: Prettier pass (commit riêng, không trộn logic)

**Files:**
- Modify: các file bị Prettier reformat (dự kiến ~15 file: `worker/src/*.ts`, `storefront/src/**/*.astro|ts|css`, `scripts/gen-totp.mjs`, `scripts/package.json`, ...)

**Interfaces:**
- Consumes: `.prettierrc.json` / `.prettierignore` (Task 1).
- Produces: `npm run format:check` exit 0.

- [ ] **Step 1: Chạy Prettier**

```bash
cd D:/static-shop-cms
npm run format
npm run format:check      # exit 0
npm run lint              # exit 0 (Prettier không được làm ESLint fail)
git status --short        # chỉ thấy file định dạng lại
```

- [ ] **Step 2: Xác nhận không đổi hành vi**

```bash
npm run lint                                     # exit 0
cd worker && npm run typecheck && npm test       # exit 0
cd ../storefront && npm run check && npm test    # exit 0
```
Nếu Prettier làm vỡ bất kỳ kiểm tra nào (vd. chuỗi trong test/assert bị đổi) → sửa lại cho đúng hành vi trước khi commit (không nới test).

- [ ] **Step 3: Commit**

```bash
cd D:/static-shop-cms
git add -A
git commit -m "style: apply prettier"
```

---

### Task 13: Release `0.2.0` (script tạo commit + tag, KHÔNG push)

**Files:**
- Modify (do script): `worker/package.json`, `worker/package-lock.json`, `storefront/package.json`, `storefront/package-lock.json`, `scripts/package.json`, `scripts/package-lock.json`

**Interfaces:**
- Consumes: `scripts/release.mjs` (Task 1), CHANGELOG heading `[0.2.0] - 2026-12-19` (Task 11), worktree sạch trên `main` (Task 12).
- Produces: commit `chore(release): v0.2.0`, annotated tag `v0.2.0`.

- [ ] **Step 1: Pre-flight**

```bash
cd D:/static-shop-cms
git status --short          # rỗng
git branch --show-current   # main
git tag -l                  # v0.1.0 v0.1.1 (chưa có v0.2.0)
```

- [ ] **Step 2: Chạy release script**

```bash
npm run release -- 0.2.0
```
Expected: script in commit + tag đã tạo và 2 lệnh push gợi ý; không tự push.

- [ ] **Step 3: Verify**

```bash
git log --oneline -3                              # HEAD: chore(release): v0.2.0
git tag -l                                        # v0.1.0 v0.1.1 v0.2.0
git cat-file -t v0.2.0                            # tag (annotated)
git show --stat --oneline v0.2.0 | head -20      # 6 file package.json + lockfile của 3 thư mục
node -e "for (const d of ['worker','storefront','scripts']) console.log(d, require('./'+d+'/package.json').version)"   # cả 3 = 0.2.0, lockfile version tương ứng
node scripts/release-check.mjs v0.2.0             # exit 0: release-check OK: v0.2.0
git status --short                                # rỗng
# xác nhận chưa push:
git log --oneline -3                              # HEAD vẫn là chore(release): v0.2.0; không có bước push nào đã chạy
git branch -vv                                    # upstream origin/main vẫn "gone" (không có push)
```
Sau cùng chạy lại nhanh: `npm run lint && cd worker && npm test` (lockfile mới vẫn nhất quán; tùy chọn `npm ci` ở 3 thư mục nếu muốn chắc chắn — `npm ci` sẽ cài lại node_modules từ lockfile).

- [ ] **Step 4: Báo cáo** — tổng kết cho người dùng: commit list, tag `v0.2.0`, các lệnh push cần chạy khi họ sẵn sàng, ghi chú các điểm lệch so với design (xem "Ghi chú thực thi" dưới).

---

## Ghi chú thực thi (các sai lệch đã kiểm chứng so với design)

1. **Test isolation:** design giả định test isolated storage; thực tế `@cloudflare/vitest-plugin@1.13.0` dùng chung D1 giữa các test và `reset()` xóa cả schema. Vì vậy `resetDb()` = `reset()` + `applyD1Migrations(...)` và mọi file test chạm DB gọi `beforeEach(resetDb)`.
2. **Root tooling:** bỏ `eslint-plugin-jsx-a11y` (6.x không tương thích ESLint 10); thêm `@eslint/js` + `globals`. Không dùng `eslint-plugin-astro`'s cấu hình `jsx-a11y-*`.
3. **env storefront:** chỉ dùng `import.meta.env` trong `src/lib/env.ts` (đã kiểm chứng thấy env CI/shell). `astro.config.mjs` cần `loadEnv` của `vite` để thấy `SITE_URL` từ `.env` local (shell env ưu tiên).
4. **Lỗi lint thật:** `worker/src/index.ts:216` `no-useless-assignment` — sửa trong Task 1.
5. **`scripts/release.mjs`** đặt ở Task 1 (root tooling), Task 13 chỉ chạy nó.
6. **GitHub Actions** dùng major hiện tại `actions/checkout@v7`, `actions/setup-node@v7` (thay cho `@v4` trong design).
7. **Fixture seed** phải chèn sẵn `publish_snapshots('current', payload_json, ...)` vì `/api/build/catalog` chỉ đọc snapshot — nếu không, build integration sẽ ra catalog rỗng.
