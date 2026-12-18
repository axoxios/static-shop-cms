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

Schema nằm tại `worker/schema.sql`, không có bảng `settings` và không có cột `deleted_at`:

- **`categories`**: danh mục sản phẩm (`id`, `name`, `slug` UNIQUE, `sort_order`).
- **`products`**: thông tin sản phẩm (`category_id` tham chiếu `categories(id) ON DELETE RESTRICT`, `status`: `active` | `out_of_stock` | `hidden`).
- **`product_images`**: ảnh gallery gắn với `products` (`r2_key`, `url`, `sort_order`).
- **`product_specs`**: thông số kỹ thuật dạng key-value (`label`, `value`).
- **`product_variants`**: phân loại/biến thể (`price`, `original_price`, `r2_key`, `image_url`, `status`: `active` | `out_of_stock`).
- **`publish_snapshots`**: **1 dòng duy nhất** (`id = 'current'`).
- **`meta`**: trạng thái vận hành (`draft_revision`, `last_publish_attempt_at`, `login_fail_count`, `login_locked_until`, `last_used_totp_step:<index>`).
