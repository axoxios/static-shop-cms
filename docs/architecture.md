# Kiến trúc hệ thống

Hệ thống tách biệt rõ phần **quản trị/dữ liệu** (Cloudflare Worker + D1 + R2) và phần **hiển thị công khai** (Astro static trên Cloudflare Pages). Mỗi thư mục (`worker/`, `storefront/`, `scripts/`) độc lập hoàn toàn, không dùng npm workspaces hay file CSS dùng chung.

## Luồng dữ liệu

```mermaid
sequenceDiagram
  participant A as Admin UI (/admin/)
  participant W as Hono Worker (/api/*)
  participant D as Cloudflare D1
  participant R as Cloudflare R2
  participant P as Cloudflare Pages (Astro)

  A->>W: Upload ảnh (POST /api/admin/uploads)
  W->>W: Kiểm tra magic bytes (JPG/PNG/WebP, ≤ 5 MB)
  W->>R: Put object UUID (immutable cache)
  A->>W: Lưu nháp SP / danh mục (db.batch + tăng draft_revision)
  W->>D: Ghi bảng draft
  A->>W: Bấm Xuất bản (POST /api/admin/publish)
  W->>D: Lưu snapshot thô vào publish_snapshots (id = 'current')
  W->>P: POST PAGES_DEPLOY_HOOK_URL (timeout 10s)
  P->>W: GET /api/build/catalog (x-api-key: BUILD_API_KEY)
  W->>D: Đọc payload_json từ publish_snapshots
  P->>P: Tính giá min, % giảm, hết hàng & build HTML tĩnh
```

## Thiết kế Database (Cloudflare D1)

Schema được quản lý bằng D1 migrations trong `worker/migrations/` (hiện tại `0001_initial.sql`), không có bảng `settings` và không có cột `deleted_at`:

- **`categories`**: danh mục sản phẩm (`id`, `name`, `slug` UNIQUE, `sort_order`).
- **`products`**: thông tin sản phẩm (`category_id` tham chiếu `categories(id) ON DELETE RESTRICT`, `status`: `active` | `out_of_stock` | `hidden`).
- **`product_images`**: ảnh gallery gắn với `products` (`r2_key`, `url`, `sort_order`). Ảnh có `sort_order` nhỏ nhất làm ảnh bìa.
- **`product_specs`**: thông số kỹ thuật dạng key-value (`label`, `value`).
- **`product_variants`**: phân loại/biến thể (`price`, `original_price`, `r2_key`, `image_url`, `status`: `active` | `out_of_stock`).
- **`publish_snapshots`**: **1 dòng duy nhất** (`id = 'current'`), lưu `payload_json`, `published_revision`, `published_at`, `deploy_status`, `deploy_error`, `deploy_triggered_at`.
- **`meta`**: trạng thái vận hành (`draft_revision`, `last_publish_attempt_at`, `login_fail_count`, `login_locked_until`, `last_used_totp_step`).

## Snapshot thô & Tính toán lúc build Astro

Snapshot trong D1 chỉ chứa dữ liệu thô (`status != 'hidden'`). Toàn bộ giá trị hiển thị được tính lúc build trong `storefront/src/lib/catalog.ts`:

- **Giá hiển thị (`Giá từ {min}`):** lấy `min` giá từ các biến thể `active`. Nếu tất cả biến thể `out_of_stock` thì lấy `min` của toàn bộ biến thể. Nếu không có biến thể thì dùng `base_price`.
- **Sắp xếp giá (`price_asc` / `price_desc`):** dùng chính giá `displayMinPrice` này.
- **Badge `-XX%`:** lấy mức giảm cao nhất trong các biến thể `active`.
- **Hết hàng:** hiển thị nhãn `Hết hàng` khi `product.status === 'out_of_stock'` hoặc toàn bộ biến thể đều `out_of_stock`. Không đẩy sản phẩm hết hàng xuống cuối danh sách.
- **Ảnh placeholder:** dùng `/placeholder-product.svg` khi sản phẩm chưa có ảnh.

## Quy ước thay đổi schema

- Mọi thay đổi schema từ nay là một file mới `worker/migrations/NNNN_mo_ta.sql` (số thứ tự tăng dần, ví dụ `0002_add_...sql`).
- **Không sửa** migration đã phát hành — mỗi file là lịch sử bất biến.
- Áp dụng local bằng `npm run db:migrate:local`, production bằng `npm run db:migrate:remote`.
- Test và restore drill đều dùng chính thư mục `worker/migrations/`.

## Chính sách R2

- Object được lưu dưới key `products/<uuid>.<ext>` với `Cache-Control: public, max-age=31536000, immutable`.
- Hệ thống **không bao giờ tự xóa** object trên R2 để tránh vỡ ảnh trên site live khi Pages đang rebuild.

## Kiểm thử & CI

- **Worker:** Vitest + `@cloudflare/vitest-plugin` chạy trong **workerd thật với D1/R2 local** (`worker/test/`, chạy bằng `npm test`). Plugin không isolate dữ liệu giữa các test — `reset()` xóa luôn schema, vì vậy mỗi test gọi `resetDb()` (reset + apply lại migrations) trong `beforeEach`. Test dùng chính thư mục `worker/migrations/` và fixture `worker/test/fixtures/seed.sql`.
- **Storefront:** Vitest cho logic tính giá/trạng thái trong `src/lib/catalog.ts` (`npm test`) + `astro check` (`npm run check`) để kiểm tra type của `.astro`.
- **Integration:** `scripts/integration.sh` (`npm run integration` ở root) mô phỏng lần chạy đầu trên máy local hoặc CI: cấu hình worker tạm → migrate → chạy `wrangler dev` → build storefront **fail-closed** (thiếu `BUILD_API_KEY` phải fail) → build với catalog rỗng → seed D1 → build seeded → `restore:drill`. Assertions nằm ở `scripts/ci-assert.mjs`.
- **CI (GitHub Actions):** `ci.yml` gồm 4 job `lint` / `worker` / `storefront` / `integration`; `release-check.yml` chạy khi push tag `v*` xác nhận version 3 package.json + CHANGELOG khớp tag.
