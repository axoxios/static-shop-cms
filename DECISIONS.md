# DECISIONS.md — Nhật ký quyết định kiến trúc & nghiệp vụ

- **Dự án:** `static-shop-cms` (Cloudflare Static Product Showcase CMS)
- **Ngày chốt:** 2026-12-19
- **Nguyên tắc thiết kế:** Ít biến cố nhất, không tự động sửa/xóa dữ liệu ngầm, không có trạng thái trung gian. Với quy mô `< 50` sản phẩm và 1 người quản trị thì ưu tiên sự đơn giản, dễ kiểm soát.

---

## 1. Kiến trúc tổng thể

| Hạng mục | Quyết định | Lý do |
| --- | --- | --- |
| Stack | **Astro static (Cloudflare Pages)** + **Hono Worker (Cloudflare Workers)** + **D1** + **R2 (Custom Domain)** | Chi phí gói Free, tốc độ tải cao, HTML tĩnh chuẩn OG cho Zalo/Facebook. |
| Cô lập dự án | **Không dùng** `shared/tokens.css`, **không dùng** script prebuild, **không dùng** npm workspaces. Mỗi thư mục (`worker/`, `storefront/`, `scripts/`) độc lập hoàn toàn với `package.json` và CSS riêng. | Khi deploy `worker/` và `storefront/` tách biệt lên Cloudflare, không bị lỗi đường dẫn chéo `../`. Admin không cần giống hệt giao diện storefront. |
| Đường dẫn Admin & API | Admin chạy ở `/admin/`, root `/` trả HTTP `302` về `/admin/`. API đặt ở `/api/*`. | Rõ ràng, tránh xung đột giữa Static Assets và route API. |
| Thư viện Admin UI | **Alpine.js** được vendor thẳng vào `worker/public/admin/vendor/alpine.min.js`. Không dùng CDN. | Đảm bảo ổn định, không phụ thuộc mạng ngoài hay bị chặn bởi CSP/nội dung bên thứ ba. |

## 2. Nghiệp vụ & Dữ liệu

| # | Hạng mục | Quyết định | Ghi chú |
| --- | --- | --- | --- |
| N1 | Thương hiệu (Branding) | **Không** có bảng `settings` và không có màn hình cấu hình trong Admin. Tên shop, mô tả SEO, logo, favicon và `og:image` mặc định nằm trong `storefront/src/site.config.ts`, ảnh đặt trong `storefront/public/`. | Muốn đổi thông tin shop chỉ cần sửa file và deploy lại Pages. |
| N2 | Logic giá & % giảm | Card trang chủ hiển thị `Giá từ {min}` lấy từ các biến thể `active`. Nếu tất cả biến thể `out_of_stock` (hoặc không có biến thể) thì lấy `min` của toàn bộ biến thể (hoặc `base_price`). Sắp xếp giá thấp→cao và cao→thấp đều dùng giá `min` này. Badge `-XX%` lấy mức giảm cao nhất trong các biến thể `active`. Nếu toàn bộ biến thể `out_of_stock` thì hiện nhãn `Hết hàng` (không đẩy xuống cuối). | Tất cả giá trị dẫn xuất (`min`, `max`, `% giảm`, trạng thái hết hàng) được **tính lúc build Astro** từ dữ liệu thô trong snapshot. |
| N3 | Xóa danh mục | **CHẶN xóa** (`409 Conflict`). Dùng `ON DELETE RESTRICT`. Nếu danh mục còn sản phẩm, trả thông báo `"Danh mục đang có N sản phẩm"` để người dùng gỡ tay trước. | Không tự gán `category_id = NULL`. |
| N4 | Xóa ảnh | **CHẶN xóa** (`409 Conflict`). Nếu ảnh đang được biến thể tham chiếu, trả thông báo `"Ảnh đang được N biến thể dùng"` để người dùng gỡ trước. | Không tự gỡ `r2_key` của biến thể. |
| N5 | R2 Object & Lưu trữ | **Không bao giờ tự xóa** object trên R2. Không có cột `deleted_at`, không có cron/GC dọn rác. | Với `< 50` sản phẩm, ảnh thừa chỉ tốn vài MB; tránh rủi ro vỡ ảnh trên site live lúc Pages đang rebuild. Cần thì dọn tay trên dashboard R2. |
| N6 | Tìm kiếm & URL | Tìm kiếm phía client **bỏ dấu tiếng Việt** (NFD, loại bỏ dấu kết hợp `\u0300-\u036f`, chuyển `đ/Đ` → `d`, hạ chữ thường). **Không** đồng bộ bộ lọc/sắp xếp lên query string. | Nút Chia sẻ chỉ chia sẻ từng sản phẩm (`/san-pham/[slug]/`). |
| N7 | Placeholder ảnh | Dùng ảnh SVG nội bộ (`storefront/public/placeholder-product.svg`) khi sản phẩm chưa có ảnh. Admin hiện cảnh báo các SP thiếu ảnh khi bấm Xuất bản nhưng **không chặn** publish. | Đảm bảo giao diện lưới luôn đều đẹp mà không làm gián đoạn thao tác admin. |
| N8 | Render nội dung | Render text thuần (`{val}`, `x-text`, `textContent`) + `white-space: pre-line` cho `description`, `specs`, `variant.name`. | Ngăn chặn Stored XSS trên cả storefront lẫn admin. |

## 3. Bảo mật & Xác thực

| # | Hạng mục | Quyết định |
| --- | --- | --- |
| B1 | Fail-closed Auth | **Không có** cờ `ALLOW_NO_AUTH`. Thiếu `TOTP_SECRETS` hoặc `JWT_SECRET` thì **mọi route `/api/admin/*`** và `/api/auth/login` trả HTTP `503 Service Unavailable`. Khi dev local, đặt secret thật trong `worker/.dev.vars`. |
| B2 | TOTP & JWT | `TOTP_SECRETS` là chuỗi Base32 phân tách dấu phẩy (trim/filter). Kiểm tra `±1` step (30s). Khóa 5 phút sau 5 lần nhập sai liên tiếp. Chặn replay bằng `last_used_totp_step` lưu trong D1. JWT ký `HS256`, lưu trong cookie `session` (`HttpOnly; Secure; SameSite=Lax`, TTL 24h). |
| B3 | CSRF & API Key | Kiểm tra `Origin === ADMIN_ORIGIN` với mọi request `POST`/`PUT`/`DELETE` trên `/api/admin/*` (bỏ qua khi header `Origin` không tồn tại? Không — với browser request luôn bắt buộc khớp; trả `403` nếu lệch). `GET /api/build/catalog` yêu cầu header `x-api-key` khớp `BUILD_API_KEY` (so sánh constant-time). |
| B4 | Upload ảnh | Kiểm tra **magic bytes** phía Worker (chỉ nhận JPG/PNG/WebP), từ chối SVG, giới hạn `5 MB/ảnh`. Put vào R2 bằng UUID key + `Cache-Control: public, max-age=31536000, immutable`. |
| B5 | Sinh TOTP ban đầu | Cung cấp script CLI local `scripts/gen-totp.mjs` (`otpauth` + `qrcode-terminal`). In secret Base32, URI `otpauth://` và QR trong terminal; không ghi file. Hỗ trợ sinh nhiều secret (`--count N`) và in chuỗi CSV để dán vào `wrangler secret put TOTP_SECRETS`. |

## 4. Luồng Xuất bản (Publish) & Hệ quả Schema

1. Kiểm tra cooldown `30s` (`429` nếu gọi quá nhanh).
2. Đọc dữ liệu Draft (`status != 'hidden'`), đóng gói **dữ liệu thô** thành JSON snapshot (không chứa trường tính sẵn).
3. Kiểm tra kích thước payload `< 2 MB` (giới hạn row D1).
4. **Ghi đè `publish_snapshots` (`id = 'current'`) vào D1 TRƯỚC.**
5. Sau đó mới gọi `POST PAGES_DEPLOY_HOOK_URL` (`AbortSignal.timeout(10000)` + `try/catch`).
6. Nếu Deploy Hook lỗi: **KHÔNG rollback snapshot**, ghi `deploy_status = 'failed'` và thông điệp lỗi đã lọc sạch vào `deploy_error`. Admin hiển thị nút **"Thử lại build"** (`POST /api/admin/retry-deploy`) chỉ để gọi lại hook.

**Hệ quả cho schema (`worker/migrations/0001_initial.sql`):**
- Không có bảng `settings`.
- Không có cột `deleted_at`.
- `products.category_id` dùng `REFERENCES categories(id) ON DELETE RESTRICT`.
- Không có `previous_r2_keys` trong `meta` vì không có dọn rác R2 tự động.

## 5. Tiêu chuẩn kỹ sư phần mềm

- Cung cấp đầy đủ file cấu hình mẫu: `worker/wrangler.toml.example`, `worker/.dev.vars.example`, `storefront/.env.example`, `.gitignore`, `.editorconfig`.
- Logging có cấu trúc (JSON) theo biến `LOG_LEVEL` (`debug` | `info` | `warn` | `error`, mặc định `info`), không bao giờ log secrets, cookies hay Deploy Hook URL.
- Quản lý phiên bản mã nguồn bằng Git với các commit rõ ràng theo từng phần, đánh version theo SemVer (`0.1.0`) trong `package.json`.

## 6. Gia cố kỹ nghệ (v0.2.0)

| # | Chủ đề | Quyết định |
| --- | --- | --- |
| E1 | Dependency | Mỗi thư mục có lockfile, cài bằng `npm ci`; Dependabot cập nhật hằng tuần. Worker/storefront không thêm runtime dependency mới cho việc hardening. |
| E2 | Test Worker | Vitest `^4.1.0` + `@cloudflare/vitest-plugin` chạy trong workerd với D1/R2 local (package `vitest-pool-workers` cũ đã deprecated). Plugin **không isolate** dữ liệu giữa test và `reset()` xóa luôn schema → mỗi test gọi `resetDb()` (reset + apply lại migrations) trong `beforeEach`. Vitest 5 khi nào stabilize thì nâng sau. |
| E3 | Test Storefront | Vitest cho logic thuần trong `catalog.ts` (`computeProduct`/`computeCatalog` đã export để test) + `@astrojs/check`. Build fail-closed khi thiếu env được assert bằng test + integration. |
| E4 | Tooling gốc | ESLint 10 (flat config) + Prettier + `.gitattributes` + `.nvmrc` (Node 22) + LICENSE MIT + SECURITY.md ở thư mục gốc. **Không** dùng `eslint-plugin-jsx-a11y` 6.x (peer chỉ ESLint ≤ 9); khi cần a11y cho JSX sẽ chọn plugin tương thích ESLint 10. Không dùng npm workspaces — giữ nguyên 4 thư mục độc lập. |
| E5 | Schema | D1 migrations `worker/migrations/NNNN_mo_ta.sql` thay cho file schema cũ; **không sửa** migration đã phát hành; áp dụng bằng `npm run db:migrate:local|remote`. Migration chỉ additive khi có thể vì không rollback tự động. |
| E6 | Backup/Restore | `d1 export` mặc định là **export đầy đủ** (schema + data + `d1_migrations`) → chỉ import được vào **DB trống**; không cờ nào tránh được xung đột vào DB đã migrate (`UNIQUE constraint failed: d1_migrations.id`). Diễn tập bằng `npm run restore:drill` (fixture `worker/test/fixtures/seed.sql`). |
| E7 | Env storefront | Code trang đọc `import.meta.env` (Astro 7 thấy env truyền qua process env lúc build); `astro.config.mjs` dùng `loadEnv` của Vite để hỗ trợ `.env` local. `robots.txt` sinh từ `SITE_URL`, sitemap loại `/catalog.json`. |
| E8 | Ảnh | Chỉ thêm thuộc tính hiển thị (`width`/`height`/`decoding`/`fetchpriority`/`loading`), không resize, không đổi schema/DB, không dùng Cloudflare Image Resizing (ngoài phạm vi). |
| E9 | A11y Admin | Thêm ARIA (tabs/dialog/status/alert/aria-label), focus vào phần tử đầu modal khi mở, `Escape` đóng modal (qua `closeProductModal` giữ confirm khi form bẩn). **Không** focus trap (non-goal). |
| E10 | Release | `npm run release -- X.Y.Z` (`scripts/release.mjs`): kiểm tra branch main/worktree sạch/CHANGELOG/tag → bump 3 package.json + lockfile → commit `chore(release): vX.Y.Z` → annotated tag; **không tự push**. CI `release-check.yml` xác minh lại tag. CI chính: `ci.yml` 4 job (lint/worker/storefront/integration). |
