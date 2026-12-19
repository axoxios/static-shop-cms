# Static Shop CMS

Hệ thống giới thiệu sản phẩm tĩnh (`< 50` SP) chạy trên Cloudflare Free Tier: **Astro + Cloudflare Pages**,
quản trị qua **Hono Worker + D1 + R2** với Alpine.js vendored (không phụ thuộc CDN).

**Không có:** giỏ hàng, liên hệ, lịch sử giá. Chỉ xem sản phẩm và nút Chia sẻ.

## Kiến trúc tóm tắt

```mermaid
flowchart LR
  Admin["Admin UI (/admin/)"] --> Worker["Hono Worker (/api/*)"]
  Worker --> D1["Cloudflare D1 (Draft + Snapshot)"]
  Worker --> R2["Cloudflare R2 (Ảnh tĩnh)"]
  Worker --> Hook["Pages Deploy Hook"]
  Hook --> Build["Astro Build (GET /api/build/catalog)"]
  Build --> Pages["Cloudflare Pages (HTML tĩnh)"]
  R2 -.-> Pages
```

## Cấu trúc thư mục

```text
static-shop-cms/
├── storefront/            # Astro 7 static (deploy Cloudflare Pages)
├── worker/                # Hono API, D1 migrations, R2 upload, config Wrangler
│   ├── migrations/        # D1 migrations (0001_initial.sql, thêm dần)
│   ├── scripts/           # restore-drill.mjs (diễn tập khôi phục)
│   ├── test/              # Vitest trên workerd + D1 local (npm test)
│   └── public/admin/      # Giao diện quản trị (Alpine.js vendored, served qua Static Assets)
├── scripts/               # Công cụ CLI local (gen-totp.mjs, ci-assert, release)
├── .github/workflows/     # CI (lint/worker/storefront/integration) + release-check
├── docs/                  # Tài liệu kỹ thuật & vận hành chi tiết
├── DECISIONS.md           # Các quyết định kiến trúc & nghiệp vụ đã khóa
├── CHANGELOG.md           # Lịch sử phiên bản (SemVer)
└── README.md
```

Yêu cầu **Node ≥ 22** (xem `.nvmrc`).

## Chạy thử local

```bash
cd scripts && npm ci && node gen-totp.mjs --count 1 --issuer "MyShop" --label "admin"
cd ../worker && npm ci && cp wrangler.toml.example wrangler.toml && cp .dev.vars.example .dev.vars
npm run db:migrate:local
# Mở .dev.vars, điền chuỗi TOTP_SECRETS vừa sinh + JWT_SECRET + BUILD_API_KEY
npm run dev
# Terminal mới:
cd ../storefront && npm ci && cp .env.example .env
# Mở .env, đặt WORKER_API_URL=http://127.0.0.1:8787 và BUILD_API_KEY trùng với worker/.dev.vars
npm run dev
```

Diễn tập khôi phục D1 (export → import vào DB trống → so sánh):

```bash
cd worker && npm run restore:drill
```

## Kiểm thử

```bash
# Worker (workerd + D1 local qua @cloudflare/vitest-plugin)
cd worker && npm run typecheck && npm test

# Storefront (Vitest + astro check)
cd ../storefront && npm run check && npm test

# Root (yêu cầu Node ≥ 22)
cd .. && npm run lint && npm run format:check
npm run integration   # worker dev thật + build storefront + restore drill
```

Truy cập Admin tại `http://127.0.0.1:8787/admin/` (truy cập `/` tự redirect `302` về `/admin/`).

## Tài liệu

- [Kiến trúc](docs/architecture.md): luồng dữ liệu, schema, snapshot thô
- [Cài đặt & Triển khai](docs/setup.md): Cloudflare, secret, TOTP, deploy lần đầu
- [Xác thực & Bảo mật](docs/security.md): TOTP, JWT, đổi secret, xử lý mất thiết bị
- [Hướng dẫn Admin](docs/admin-guide.md): sản phẩm, danh mục, ảnh, publish
- [Sao lưu & Khôi phục](docs/backup-restore.md): export/restore D1, ảnh R2
- [Xử lý sự cố](docs/troubleshooting.md): lỗi 503/403/429, build fail, cache OG Zalo
- [Quy trình phát hành](docs/release.md): release checklist, deploy, rollback
- [Quyết định thiết kế](DECISIONS.md): các quyết định kiến trúc và lý do

## Cấu hình (biến môi trường & secret)

| Tên biến                | Nơi đặt         | Bắt buộc         | Mô tả                                                                                    |
| ----------------------- | --------------- | ---------------- | ---------------------------------------------------------------------------------------- |
| `TOTP_SECRETS`          | Worker (Secret) | Có               | Chuỗi secret Base32 phân tách dấu phẩy. Thiếu → mọi route admin trả `503` (fail-closed). |
| `JWT_SECRET`            | Worker (Secret) | Có               | Khóa bí mật ký cookie phiên `HS256` (nên ≥ 32 ký tự ngẫu nhiên).                         |
| `BUILD_API_KEY`         | Worker (Secret) | Có               | Khóa xác thực header `x-api-key` cho endpoint `GET /api/build/catalog`.                  |
| `PAGES_DEPLOY_HOOK_URL` | Worker (Secret) | Có (khi publish) | URL Deploy Hook của Cloudflare Pages để trigger build mới.                               |
| `R2_PUBLIC_URL`         | Worker (Var)    | Có               | Custom Domain trỏ tới R2 bucket (không có dấu `/` ở cuối).                               |
| `ADMIN_ORIGIN`          | Worker (Var)    | Có               | Origin chính thức của Admin dùng kiểm tra CSRF (VD: `https://admin.example.com`).        |
| `LOG_LEVEL`             | Worker (Var)    | Không            | Mức log JSON: `debug`, `info` (mặc định), `warn`, `error`.                               |
| `WORKER_API_URL`        | Pages (Var)     | Có               | URL gốc của Worker để Astro lấy catalog lúc build.                                       |
| `BUILD_API_KEY`         | Pages (Secret)  | Có               | Trùng với Worker. **Không** thêm tiền tố `PUBLIC_`.                                      |
| `SITE_URL`              | Pages (Var)     | Có               | Domain public của storefront để tạo `og:url` và `og:image` tuyệt đối.                    |
