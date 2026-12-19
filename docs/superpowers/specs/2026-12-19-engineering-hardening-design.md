# Thiết kế: Gia cố kỹ nghệ (Engineering Hardening) — static-shop-cms v0.2.0

- **Ngày:** 2026-12-19
- **Trạng thái:** Đã duyệt (2026-12-19)
- **Phạm vi:** nhóm "nghiêm trọng" + "quan trọng" + D1 migrations + restore drill + quy trình release
- **Ngoài phạm vi (đã chốt với người dùng):** CSP, Cloudflare Image Resizing

---

## 1. Bối cảnh

Repo hiện có 45 file, 3 package độc lập (`worker/`, `storefront/`, `scripts/`), chưa từng deploy và chưa từng chạy thử toàn bộ pipeline. Đánh giá trước đó xác định các lỗ hổng:

- Không có test, không có CI, không commit lockfile (đã gây sự cố lệch TypeScript 5.7→5.9), không LICENSE, không linter/formatter.
- Storefront không được typecheck (`astro check`), env vars không được khai báo kiểu.
- Thiếu `robots.txt`/`sitemap`, ảnh không có kích thước, admin không có thuộc tính trợ năng.
- Schema D1 ở dạng `schema.sql` một lần (không versioning), chưa có quy trình diễn tập khôi phục, chưa có quy trình release.

Người dùng đã quyết định:

1. Test Worker bằng `@cloudflare/vitest-plugin` (workerd + D1 thật).
2. Nâng major mới nhất (wrangler 4, workers-types 5, Astro 7, Hono mới nhất), fallback có ghi chú nếu vỡ.
3. Tối ưu ảnh mức tối thiểu (thuộc tính + CSS), không đổi backend/DB.
4. Bỏ CSP và Image Resizing khỏi phạm vi.

## 2. Mục tiêu

- Mọi thay đổi mã nguồn được kiểm chứng tự động (test + typecheck + lint + build) trước khi release.
- Một lần duy nhất: chạy thử được toàn bộ pipeline local (migrations → seed → worker → storefront build → restore drill) và tái lập được trong CI.
- Schema có versioning (migrations), backup có quy trình diễn tập khôi phục thật.
- Quy trình release có script + checklist + kiểm tra tự động.
- Repo đạt chuẩn tối thiểu của một dự án mở: LICENSE, SECURITY, `.gitattributes`, `.nvmrc`, lockfile.

## 3. Không làm (non-goals)

- CSP, Image Resizing, thumbnail generation, lưu kích thước ảnh vào DB.
- Docker, ORM, npm workspaces (giữ nguyên DECISIONS §1), E2E browser test, audit log đa người dùng, queue/job system.
- Không đổi hành vi nghiệp vụ (giá, publish, xác thực); chỉ gia cố và bổ sung hạ tầng chất lượng.
- Không push, không deploy trong đợt này (người dùng tự quyết định sau).

## 4. Anti-goals (coi như thất bại nếu xảy ra)

- Làm yếu đi fail-closed auth hoặc nới lỏng bất kỳ kiểm tra bảo mật nào.
- Thêm phụ thuộc runtime mới vào Worker/Storefront ngoài các thư viện đã dùng.
- Làm hỏng khả năng deploy độc lập từng thư mục của Cloudflare (không có import chéo `../`).
- Build chậm đi đáng kể hoặc test phụ thuộc mạng ngoài.

## 5. Ràng buộc

- 3 package độc lập, mỗi thư mục có `package.json` + lockfile riêng. Thư mục gốc chỉ chứa **dev-tooling** (lint/format/release), không chứa mã chạy sản phẩm.
- Fail-closed là bất biến: thiếu `TOTP_SECRETS`/`JWT_SECRET`/`BUILD_API_KEY` vẫn phải trả 503; test phải khẳng định điều này.
- Không commit secret; `wrangler.toml`, `.dev.vars` vẫn nằm trong `.gitignore`.
- Chạy được trên Windows (máy dev) và Ubuntu (CI).
- UI/docs tiếp tục bằng tiếng Việt.

## 6. Phương án đã cân nhắc & lựa chọn

| Chủ đề | Phương án A (đã chọn) | Phương án B | Lý do chọn A |
|---|---|---|---|
| Test Worker | `@cloudflare/vitest-plugin`: workerd thật, D1 thật, dùng chung `migrations/` | Vitest thường + fake D1/WebCrypto | SQL atomic của replay guard/lockout chỉ kiểm chứng được với D1 thật |
| Dependency | Lên major mới nhất (wrangler 4, workers-types 5, Astro 7, Hono 5) | Chỉ patch trong major hiện tại | Chưa deploy nên rủi ro thấp; được `wrangler d1 migrations` mới; CI sẽ bắt lỗi |
| Tối ưu ảnh | `width`/`height` + `decoding` + `fetchpriority`, CSS giữ nguyên | Canvas resize phía admin / lưu dimensions vào DB | Rủi ro thấp nhất, không đổi backend; giảm CLS; đúng Free tier |

Các quyết định còn lại trong tài liệu này là đề xuất của người viết thiết kế; người dùng có thể sửa.

## 7. Thiết kế chi tiết

### 7.1 Lockfile & dependency (mục "nghiêm trọng")

- Commit `package-lock.json` cho `worker/`, `storefront/`, `scripts/` và thư mục gốc mới. Mọi nơi dùng `npm ci` (CI) / `npm install` (dev).
- **Thư mục gốc có `package.json` mới** (`private: true`, chỉ devDependencies): ESLint, Prettier, TypeScript, plugin Astro. Không phải workspace; không ảnh hưởng deploy vì Cloudflare build từ `worker/` và `storefront/`.
- Ghim TypeScript `~5.9.3` ở mọi nơi để tránh drift đã từng xảy ra (TS 5.9 thu hẹp `BufferSource`).
- Nâng cấp (đã kiểm chứng cài đặt thật trên Windows, Node 24.22):
  - `worker`: `wrangler ^4.176.0`, `@cloudflare/workers-types ^5.20261217.1`, `hono ^5.0.3` (fallback `^4.13.27` nếu test/typecheck vỡ), `vitest ^4.1.0`, **`@cloudflare/vitest-plugin ^1.13.0`**.
  - `storefront`: `astro ^7.5.2`, `@astrojs/check ^0.9.12`, `@astrojs/sitemap ^3.7.8`, `vitest ^4.1.0`.
  - `scripts`: giữ nguyên phiên bản.
  - `wrangler.toml.example` **và config test**: `compatibility_date = "2026-08-01"` (đã kiểm chứng chạy được; workerd giới hạn ngày tối đa nên không dùng ngày tương lai gần).
- **`@cloudflare/vitest-pool-workers` đã bị deprecate và đổi tên thành `@cloudflare/vitest-plugin`** — dùng tên mới.
- `.github/dependabot.yml`: hàng tuần cho 4 thư mục npm + GitHub Actions.

### 7.2 Test (mục "nghiêm trọng")

**Worker — vitest-plugin:**

- `worker/vitest.config.ts` dùng `cloudflareTest()` của `@cloudflare/vitest-plugin`, cấu hình Miniflare trực tiếp (không phụ thuộc `wrangler.toml` vì file đó bị gitignore): `compatibilityDate: '2026-08-01'`, `compatibilityFlags: ['nodejs_compat']`, `d1Databases: ['DB']`, `r2Buckets: ['IMAGES']`, bindings giả đủ để auth chạy (TOTP_SECRETS/JWT_SECRET/BUILD_API_KEY/ADMIN_ORIGIN/R2_PUBLIC_URL/LOG_LEVEL).
- **Migrations được đọc ở config (Node)** — `const migrations = await readD1Migrations('./migrations')` — rồi truyền vào binding `TEST_MIGRATIONS`. Setup file chạy trong workerd **không được import** `readD1Migrations` (kéo miniflare vào runtime → lỗi `node:os`/`node:process`).
- `worker/test/apply-migrations.ts` (setupFiles): `await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)` — test chạy trên chính migrations sẽ deploy. (Đã kiểm chứng: 2 test pass, D1 đọc được dữ liệu do migration tạo, `crypto.subtle` HMAC thật.)
- `worker/test/helpers.ts`: `makeEnv(overrides)` (lấy `DB`/`IMAGES` từ `cloudflare:test`, cho phép ghi đè để test fail-closed), `resetDb()` (xóa dữ liệu giữa các test), fixture.
- Các file test:
  - `auth.unit.test.ts`: `parseTotpSecrets`, `getAuthConfigError` (ma trận thiếu/sai định dạng), `constantTimeEqual`, vector TOTP RFC 6238 (secret `GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ`, các step 59 / 1111111109 / 1234567890 / 2000000000 / 20000000000), JWT sign/verify + tamper + sai `alg` + hết hạn.
  - `auth.db.test.ts`: replay guard theo từng secret (2 secret độc lập), step tiến đúng, lockout sau 5 lần sai, hết khóa (seed `login_locked_until`), reset sau đăng nhập thành công.
  - `upload.test.ts`: magic bytes 3 định dạng; từ chối SVG/HTML/giả Content-Type; < 12 byte; > 5 MB; thiếu `R2_PUBLIC_URL` → lỗi trước khi put R2.
  - `api.test.ts`: `/api/health`; 503 fail-closed với env thiếu; CSRF 403; login happy path (cookie `HttpOnly`, `SameSite=Lax`); middleware admin 401/403; `GET /api/build/catalog` 401/503/200 + payload.
  - `publish.test.ts`: cooldown 30s; snapshot > 2 MB bị từ chối; snapshot ghi trước khi gọi hook; hook lỗi → `deploy_status='failed'` + URL bị lọc; `retry-deploy`.
- Dùng `vi.spyOn(globalThis, 'fetch')` / `vi.stubGlobal('fetch', ...)` để giả lập Deploy Hook — **đã kiểm chứng spy/stub hoạt động trong workerd với vitest 4** (`fetchMock` không còn tồn tại ở plugin mới).
- Gọi API qua `app.request(path, init, env)` của Hono trực tiếp trong test (đã kiểm chứng: D1 binding truyền qua tham số thứ 3 hoạt động). Không cần dựng service binding/SELF cho các route API; `SELF` chỉ dùng nếu muốn test như request thật tới Worker đã cấu hình `main`.
- **Thay đổi API nhỏ:** export `generateTotpAtStep` từ `auth.ts` để test vector RFC (giữ nguyên hành vi).

**Storefront — Vitest (node):**

- Export `computeProduct` từ `catalog.ts`.
- `catalog.test.ts`: ma trận N2 trong DECISIONS (variants active/OOS/hỗn hợp/rỗng, `min` price, discount max, category map, cover fallback placeholder).
- Không test `fetch` build-time ở tầng unit (được phủ bởi job integration 7.3).

**Scripts:** không thêm test (non-goal).

### 7.3 CI (mục "nghiêm trọng")

`.github/workflows/ci.yml`, trigger `push` + `pull_request` + `workflow_dispatch`:

1. `lint` (root): `npm ci` → `npm run lint` → `npm run format:check`.
2. `worker`: `npm ci` → `npm run typecheck` → `npm test`.
3. `storefront`: `npm ci` → `npm run check` → `npm test`.
4. `integration` (needs 1–3): mô phỏng lần chạy thật đầu tiên
   - copy `wrangler.toml.example` → `wrangler.toml` (chỉ trong runner), tạo `.dev.vars` test;
   - `wrangler d1 migrations apply --local` rồi seed `worker/test/fixtures/seed.sql`;
   - chạy `wrangler dev --local --port 8787` nền, poll `/api/health` (timeout 60s);
   - `storefront: npm run build` với `WORKER_API_URL`/`BUILD_API_KEY`/`SITE_URL`;
   - khẳng định `dist/` có trang sản phẩm + `catalog.json`;
   - chạy restore drill (7.11).

- `actions/setup-node@v4` với `node-version-file: .nvmrc`, cache npm cho 4 lockfile.
- `.github/workflows/release-check.yml`: khi push tag `v*`, kiểm tra tag khớp version 3 package và CHANGELOG có heading tương ứng.

### 7.4 Lint & format (mục "nghiêm trọng")

- `eslint.config.js` flat config ở gốc: `js.configs.recommended` + `typescript-eslint` (recommended, không type-checked để giữ tốc độ) cho `**/*.ts`, `eslint-plugin-astro` cho `**/*.astro`; ignores: `node_modules`, `dist`, `.astro`, `.wrangler`, `**/vendor/**`, lockfile.
- `.prettierrc.json`: `singleQuote`, `printWidth 120`, `trailingComma "all"`, plugin Astro; `.prettierignore`: vendor, lockfile, build output.
- Script gốc: `lint`, `lint:fix`, `format`, `format:check`.
- Sau khi hoàn tất code, chạy Prettier một lần trong commit riêng (`style: apply prettier`) — chấp nhận diff lớn vì repo chưa push.
- Lỗi ESLint thật được sửa; nếu phát hiện bug nghiệp vụ thì tách commit riêng và báo người dùng.

### 7.5 astro check & env types (mục "quan trọng")

- `storefront/src/env.d.ts`: `/// <reference types="astro/client" />` + khai báo `ImportMetaEnv` cho `WORKER_API_URL`, `BUILD_API_KEY`, `SITE_URL`.
- Thêm `src/lib/env.ts` đọc env có kiểu (dùng `import.meta.env`, bỏ phụ thuộc `process.env` không có type), refactor `BaseLayout.astro` và `catalog.ts` sang helper này.
- Script `check: astro check`; CI chạy.

### 7.6 SEO (mục "quan trọng")

- `astro.config.mjs`: thêm `@astrojs/sitemap` với `site` lấy từ `SITE_URL`; lọc loại `/catalog.json`.
- `src/pages/robots.txt.ts`: sinh `robots.txt` với `Sitemap: ${SITE_URL}/sitemap-index.xml`.
- Giữ `trailingSlash: 'always'`.

### 7.7 Ảnh (mục "quan trọng", mức tối thiểu)

- `ProductCard.astro`: `width="400" height="400"` + `decoding="async"` (giữ `loading="lazy"`).
- Trang chi tiết: ảnh chính `width="840" height="840"`, `fetchpriority="high"`, `decoding="async"`; thumbnail `width="64" height="64"`.
- CSS giữ nguyên (`aspect-ratio`, `object-fit: cover` là nguồn sự thật về hiển thị).
- Không đổi backend, không đổi DB.

### 7.8 Trợ năng admin (mục "quan trọng")

Trong `worker/public/admin/index.html` + `app.js`:

- Toast: `role="status"` + `aria-live` (lỗi dùng `assertive`).
- Modal sản phẩm & xem trước: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`; đóng bằng `Escape`; focus vào ô đầu tiên khi mở.
- Tabs: `role="tablist"/"tab"/"tabpanel"` + `aria-selected`.
- Nút chỉ có icon (↑ ↓ ✕): thêm `aria-label` (giữ `title`).
- Thông báo lỗi đăng nhập: `role="alert"`.
- Không làm focus trap (ghi nhận là non-goal để giữ phạm vi).

### 7.9 Chuẩn repo (mục "quan trọng")

- `.gitattributes`: `* text=auto eol=lf`; `*.min.js -text`; binary cho png/jpg/webp/ico; `*.sql text eol=lf`.
- `.nvmrc` (gốc + `storefront/`) = `22`; `engines.node >= 22` ở package gốc; ghi chú đặt `NODE_VERSION=22` trong Cloudflare Pages. *(Đã kiểm chứng test chạy được trên cả Node 22.24 lẫn 24.22.)*
- `LICENSE` MIT (© 2026 axoxios) + trường `license` trong 4 `package.json`.
- `SECURITY.md` ngắn (báo lỗi riêng tư, không mở issue công khai).
- `.gitignore` bổ sung: `**/.wrangler/`, `coverage/`, thư mục tạm của restore drill.

### 7.10 D1 migrations

- Tạo `worker/migrations/0001_initial.sql` = nội dung schema hiện tại (bỏ `PRAGMA foreign_keys` vì D1 bật FK mặc định).
- **Xóa `worker/schema.sql`**; scripts `db:migrate:local` / `db:migrate:remote` (`wrangler d1 migrations apply ...`).
- Cập nhật toàn bộ tài liệu tham chiếu (`setup.md`, `backup-restore.md`, `troubleshooting.md`, `architecture.md`, `README.md`, `DECISIONS.md`).
- Quy ước mới ghi trong `architecture.md`: mọi thay đổi schema từ nay là file `NNNN_mo_ta.sql`; không sửa migration đã phát hành.
- Test và restore drill đều dùng chính thư mục `migrations/`.

### 7.11 Restore drill

- `worker/scripts/restore-drill.mjs` (chạy `npm run restore:drill`):
  1. Tạo thư mục tạm A và B; mỗi thư mục là một "project wrangler" tối giản (copy `wrangler.toml.example` → `wrangler.toml`, cùng `migrations/`), dùng `--persist-to <dir>` để tách biệt hoàn toàn local state.
  2. A: `wrangler d1 migrations apply --local -y` → seed fixture → **export đầy đủ** `wrangler d1 export <db> --local --output=backup.sql` (gồm schema, dữ liệu và bảng `d1_migrations`).
  3. B: **DB trống hoàn toàn** (không chạy `migrations apply` trên B) → `wrangler d1 execute <db> --local --persist-to B --file=backup.sql`. Export đầy đủ đã chứa schema + lịch sử migrations nên import trực tiếp là khôi phục trọn vẹn.
     - *Đã kiểm chứng bằng probe trên wrangler 4.176.0:* import export đầy đủ vào DB trống → exit 0. Các đường khác **đều thất bại**: apply migrations trước rồi import export đầy đủ → `UNIQUE constraint failed: d1_migrations.id`; export `--table` (bỏ `d1_migrations`) vẫn chứa `CREATE TABLE` (không `IF NOT EXISTS`) → `table ... already exists`; `--no-schema` vẫn chứa `INSERT INTO d1_migrations` → `UNIQUE constraint failed: d1_migrations.id`.
  4. So sánh số dòng từng bảng + giá trị `meta` giữa A và B; lệch → exit 1. `--keep` để giữ thư mục tạm.
  - Gọi wrangler qua `node node_modules/wrangler/bin/wrangler.js` (cross-platform, không phụ thuộc npx). Script phải kiểm tra **exit code** của từng lệnh wrangler (wrangler trả 1 khi SQL lỗi — đã kiểm chứng).
- `docs/backup-restore.md`: thêm mục "Diễn tập khôi phục" + quy trình prod: export đầy đủ → khôi phục vào **DB trống mới** (D1 mới hoặc DB đã xóa toàn bộ bảng, kể cả `d1_migrations`) → publish lại. **Cảnh báo đã kiểm chứng:** không thể import export đầy đủ vào DB đã migrate (xung đột `d1_migrations`) và cũng không có cờ `--table`/`--no-schema` nào tránh được xung đột; phải dùng DB trống.
- CI job integration chạy drill này.

### 7.12 Quy trình release

- `scripts/release.mjs` (chạy `npm run release -- 0.2.0`):
  - Kiểm tra: branch `main`, worktree sạch, CHANGELOG đã có heading `## [x.y.z] - YYYY-MM-DD`, tag chưa tồn tại.
  - Cập nhật `version` trong 3 `package.json`, chạy `npm install --package-lock-only` từng thư mục.
  - Commit `chore(release): vX.Y.Z`, tạo annotated tag, **in lệnh push** (không tự push).
- `docs/release.md`: checklist đầy đủ (test xanh → CHANGELOG → version → tag → push → deploy Worker → deploy Pages → smoke test → rollback: deploy lại tag trước + khôi phục snapshot).
- Bump `0.2.0` + mục CHANGELOG cho toàn bộ đợt này, thực hiện ở bước cuối.

## 8. Cấu trúc file mới / thay đổi chính

```text
static-shop-cms/
├── .github/
│   ├── dependabot.yml                  [mới]
│   └── workflows/{ci.yml,release-check.yml}   [mới]
├── .gitattributes                      [mới]
├── .nvmrc                              [mới]
├── .prettierrc.json, .prettierignore   [mới]
├── eslint.config.js                    [mới]
├── package.json, package-lock.json     [mới – dev tooling]
├── LICENSE, SECURITY.md                [mới]
├── scripts/release.mjs                 [mới]
├── docs/release.md                     [mới]
├── docs/superpowers/specs/…            [tài liệu này]
├── worker/
│   ├── package.json, package-lock.json
│   ├── vitest.config.ts                [mới]
│   ├── migrations/0001_initial.sql     [mới]
│   ├── schema.sql                      [xóa]
│   ├── scripts/restore-drill.mjs       [mới]
│   └── test/{apply-migrations.ts,helpers.ts,*test.ts,fixtures/seed.sql}  [mới]
└── storefront/
    ├── package.json, package-lock.json
    ├── astro.config.mjs                [sửa]
    ├── vitest.config.ts                [mới]
    └── src/{env.d.ts, lib/env.ts, lib/catalog.test.ts, pages/robots.txt.ts}  [mới]
```

## 9. Thứ tự thực hiện & commit

1. `chore: add root tooling, lockfiles, repo standards` (root package, lockfile 3 package, `.gitattributes`, `.nvmrc`, LICENSE, SECURITY, dependabot).
2. `chore: upgrade dependencies to latest majors` (wrangler 4, workers-types 5, Astro 7, Hono 5, pin TS).
3. `feat(worker): version schema with D1 migrations` (0001, xóa schema.sql, scripts, doc refs).
4. `test(worker): add vitest-pool-workers suite` (config, migrations apply, unit/db/api/publish tests).
5. `test(storefront): cover catalog pricing rules` (export computeProduct, vitest).
6. `feat(storefront): add env typing, sitemap and robots` (+ `astro check`).
7. `feat(storefront): image dimension attributes`.
8. `feat(admin): accessibility improvements`.
9. `feat(worker): add restore drill script and fixtures`.
10. `feat(ci): add lint/test/build/integration workflows`.
11. `docs: update guides for migrations, drill and release`.
12. `style: apply prettier` (một lần).
13. `chore(release): v0.2.0` (script tạo).

## 10. Tiêu chí hoàn thành (phải chứng minh bằng lệnh chạy được)

- `npm ci` thành công ở 4 thư mục.
- `worker`: `npm run typecheck` exit 0; `npm test` toàn bộ pass.
- `storefront`: `npm run check` exit 0; `npm test` pass; `npm run build` thành công khi trỏ vào worker local.
- Root: `npm run lint` và `npm run format:check` exit 0.
- `worker: npm run restore:drill` exit 0.
- Kịch bản integration của CI chạy được local (script `docs/release.md` mô tả lệnh tương đương).
- `release-check` pass khi mô phỏng tag `v0.2.0` (tạo tag thử rồi xóa) và fail khi lệch version.
- Không có thay đổi hành vi nghiệp vụ: snapshot, giá, auth giữ nguyên; mọi test fail-closed xanh.

## 11. Rủi ro & fallback

| Rủi ro | Fallback |
|---|---|
| Astro 7 đổi API component/build | **Đã kiểm chứng: build + `astro check` pass (0 errors)** với source hiện tại; nếu vẫn vỡ khi thêm env.d.ts/sitemap → hạ `astro@^5` mới nhất, ghi CHANGELOG |
| Hono 5 đổi API | Ở lại `hono@^4.13` |
| `@cloudflare/workers-types` 5 đổi cấu trúc | Ghim `4.20260702.1` (đã chạy tốt) |
| ESLint 10 chưa tương thích plugin | Hạ ESLint 9 LTS (eslint-plugin-astro yêu cầu ≥10, nên chỉ hạ khi buộc phải chọn plugin khác) |
| Wrangler 4 đổi cờ `d1 export/execute` | **Đã kiểm chứng toàn bộ luồng drill trên wrangler 4.176.0**; nếu vẫn đổi ở tương lai → điều chỉnh script |
| Prettier tạo diff lớn | Commit riêng, không trộn với thay đổi logic |
| vitest-plugin lệch phiên bản | **Đã kiểm chứng cặp vitest 4.1.0 + vitest-plugin 1.13.0 chạy pass trên Windows** |
| CI integration flaky do khởi động worker | Poll `/api/health` có timeout + log khi thất bại |
| `compatibility_date` quá mới so với workerd | **Đã gặp thật**: 2026-12-01 bị từ chối (workerd tối đa 2026-08-22). Dùng `2026-08-01` |

## 12. Phần dành cho builder quyết

- Bộ rule ESLint cụ thể (mức recommended, thêm rule nào nếu cần).
- Nội dung fixture seed (số danh mục/sản phẩm mẫu, sản phẩm không ảnh, sản phẩm toàn OOS).
- Cấu trúc chi tiết test (bao nhiêu case, tên describe) miễn phủ các hành vi ở 7.2.
- Cách hiển thị lỗi build Astro trong `catalog.ts` (thông điệp giữ nguyên).
- Việc có thêm `workflow_dispatch`/badge hay không.
