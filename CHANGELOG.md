# Changelog

Tất cả thay đổi đáng chú ý của dự án được ghi tại đây theo chuẩn [Semantic Versioning](https://semver.org/).

## [0.2.1] - 2026-12-19

### Changed

- **Vitest 5:** nâng `vitest` từ `^4.1.12` lên `^5.1.2` ở `worker/` và `storefront/` (Dependabot PR #3, #5; CI và toàn bộ suite 71 + 19 test pass).
- **Quyết định TypeScript:** từ chối bản nâng `~7.0.2` do Dependabot — `@astrojs/check` và `typescript-eslint` 8.x chưa hỗ trợ TS 7 (Đã đóng 3 PR #1, #2, #4; dự án tiếp tục ghim `~5.9.3`).

## [0.2.0] - 2026-12-19

### Added

- **Tooling gốc:** ESLint 10 (flat config) + Prettier (kèm `lint`/`format` scripts), `.gitattributes`, `.nvmrc` (Node ≥ 22), `LICENSE` (MIT), `SECURITY.md`, giữ `.editorconfig` hiện có, Dependabot (npm hằng tuần × 4 thư mục + github-actions), lockfile cho cả 4 thư mục (cài bằng `npm ci`).
- **Schema:** quản lý schema bằng D1 migrations (`worker/migrations/0001_initial.sql`, thay `schema.sql`); scripts `npm run db:migrate:local|remote`.
- **Kiểm thử Worker:** Vitest + `@cloudflare/vitest-plugin` chạy trong workerd với D1/R2 local — 71 test phủ TOTP/JWT (kể cả RFC 6238 vectors), chống replay/lockout, upload magic-bytes + giới hạn 5 MB, fail-closed 503, CSRF, publish/cooldown/retry-deploy.
- **Kiểm thử Storefront:** Vitest cho logic tính giá/trạng thái (`computeProduct`/`computeCatalog`), env helpers, robots; script `npm run check` (`astro check`).
- **SEO:** endpoint `robots.txt` (sitemap theo `SITE_URL`, fail-closed khi thiếu), sitemap `@astrojs/sitemap` loại `/catalog.json`, `SITE_URL` hỗ trợ qua `.env` trong `astro.config.mjs`.
- **Ảnh:** thuộc tính `width`/`height`/`decoding`/`fetchpriority`/`loading` cho ảnh sản phẩm (card 400×400, ảnh chính 840×840, thumbnail 64×64).
- **A11y Admin:** `role="tablist"/"tab"/"tabpanel"` cho tabs, `role="dialog"/"aria-modal"` + label cho 2 modal, `role="status"`/`aria-live` cho toast, `role="alert"` cho lỗi đăng nhập, `aria-label` cho các nút icon, focus vào ô tên khi mở modal sản phẩm, `Escape` đóng modal.
- **Restore drill:** `npm run restore:drill` (export đầy đủ → import vào DB trống → so sánh từng bảng) + fixture `worker/test/fixtures/seed.sql`.
- **CI:** `.github/workflows/ci.yml` (lint / worker / storefront / integration) + `release-check.yml` (tag `v*`); `scripts/integration.sh` chạy toàn bộ luồng local/CI (fail-closed build, catalog rỗng, seeded, restore drill).
- **Tài liệu:** `docs/release.md` (release checklist, deploy, rollback, smoke test).

### Changed

- **Nâng cấp major:** wrangler 4, `@cloudflare/workers-types` 5, Hono 5, Astro 7, vitest `^4.1.0`, `@astrojs/check`, TypeScript ghim `~5.9.3`; `compatibility_date = "2026-08-01"`.
- `env` của storefront đọc qua helper `getWorkerApiUrl()/getBuildApiKey()/getSiteUrl()` (vẫn giữ nguyên thông điệp lỗi fail-closed).

### Fixed

- (không có sửa lỗi hành vi người dùng cuối trong lần này)

## [0.1.1] - 2026-12-19

### Fixed

- **Storefront build safety:** xóa dấu `---` thừa gây lỗi cú pháp trong `storefront/src/pages/catalog.json.ts`; `catalog.ts` và `BaseLayout.astro` giờ báo lỗi build rõ ràng (fail-closed) khi thiếu `WORKER_API_URL`, `BUILD_API_KEY` hoặc `SITE_URL`; thêm timeout `15s` cho fetch catalog.
- **Auth & CSRF:** kiểm tra Base32 hợp lệ cho `TOTP_SECRETS` và độ dài tối thiểu 32 ký tự cho `JWT_SECRET` (trả `503` thay vì `500`); thêm kiểm tra CSRF `Origin` cho `/api/auth/login` và `/api/auth/logout`; chuyển `last_used_totp_step` sang theo từng secret (`last_used_totp_step:<index>`) với SQL atomic guard và atomic `login_fail_count`; bỏ early return trong `constantTimeEqual`; thêm `worker/public/_headers` cho `/admin/*`.
- **Worker reliability & validation:** thêm `app.onError` log JSON; kiểm tra `R2_PUBLIC_URL` trước khi put lên R2; trả `400` cho giá âm/không hợp lệ thay vì ép về `0₫`; validate URL ảnh/key khớp `R2_PUBLIC_URL` & `products/`; bắt lỗi `FOREIGN KEY` khi xóa danh mục (`409`); xóa endpoint chết `DELETE /api/admin/products/:id/images/:imageId`; thêm header `Retry-After` cho `429`.
- **Publish flow:** kiểm tra giới hạn `< 2 MB` trước khi giữ cooldown 30s; reservation cooldown atomic bằng SQL `UPDATE`; không đọc dữ liệu con của SP `hidden`; hiển thị nút **Thử lại cập nhật** kèm đếm ngược 30s kể cả khi trạng thái bị kẹt `idle`.
- **Admin & Storefront UX:** đóng modal và giải thích rõ khi phiên `401` hết hạn; cảnh báo khi đóng form có thay đổi chưa lưu; chặn lưu biến thể thiếu tên thay vì âm thầm bỏ qua; giữ `specs[].id` ổn định; báo chi tiết kết quả từng file khi upload nhiều ảnh; cho phép dán mã 2FA có dấu cách; sửa header mobile `global.css`; chặn xóa lưới SSR khi `/catalog.json` chưa tải xong; sửa `ShareButton` kiểm tra kết quả `execCommand`; cập nhật ảnh mặc định và nhãn `Hết hàng` khi đổi biến thể.
- **CLI & Docs:** `scripts/gen-totp.mjs` thoát mã lỗi khác 0 khi sai tham số; cập nhật hướng dẫn cooldown 30s trong `docs/admin-guide.md`.

## [0.1.0] - 2026-12-19

### Added

- `DECISIONS.md` khóa toàn bộ nguyên tắc kiến trúc, nghiệp vụ và bảo mật.
- `worker/schema.sql`: D1 schema idempotent (`categories`, `products` với `ON DELETE RESTRICT`, `product_images`, `product_specs`, `product_variants`, `publish_snapshots`, `meta`).
- `worker/`: Hono Worker gồm fail-closed TOTP CSV + JWT HS256 auth, kiểm tra magic bytes upload R2, luồng publish lưu snapshot trước rồi gọi Deploy Hook kèm `retry-deploy`, structured logger theo `LOG_LEVEL`.
- `worker/public/admin/`: Giao diện quản trị với Alpine.js 3.14.8 vendored (không CDN), cảnh báo SP thiếu ảnh không chặn xuất bản, chặn xóa danh mục/ảnh đang được tham chiếu, xem trước plain-text an toàn.
- `storefront/`: Astro 5 static storefront với `site.config.ts`, tìm kiếm bỏ dấu tiếng Việt phía client, tính `Giá từ {min}` / badge `-XX%` / `Hết hàng` lúc build, trang chi tiết sản phẩm có Open Graph tĩnh và nút Chia sẻ.
- `scripts/gen-totp.mjs`: Công cụ CLI local sinh TOTP secret Base32 + QR code trong terminal.
- Các file cấu hình mẫu: `worker/wrangler.toml.example`, `worker/.dev.vars.example`, `storefront/.env.example`, `.gitignore`, `.editorconfig`.
