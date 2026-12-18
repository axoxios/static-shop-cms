# Static Shop CMS

Hệ thống giới thiệu sản phẩm tĩnh kiểu Shopee chạy trên **Cloudflare Free Tier**:
- **`worker/`**: Cloudflare Worker (Hono + D1 + R2 + Static Assets Admin dùng Alpine.js vendored)
- **`storefront/`**: Website tĩnh **Astro** deploy lên Cloudflare Pages
- **`scripts/`**: Script CLI local sinh secret 2FA TOTP & mã QR trong terminal

Xem toàn bộ các quyết định kiến trúc & nghiệp vụ đã khóa tại [`DECISIONS.md`](./DECISIONS.md).

## Cấu trúc dự án

```text
static-shop-cms/
├── DECISIONS.md
├── CHANGELOG.md
├── README.md
├── scripts/
│   ├── package.json
│   └── gen-totp.mjs              # Sinh TOTP Base32 + QR terminal (không ghi file)
├── worker/
│   ├── package.json
│   ├── tsconfig.json
│   ├── wrangler.toml.example
│   ├── .dev.vars.example
│   ├── schema.sql                # D1 schema (idempotent)
│   ├── src/
│   │   ├── index.ts              # Hono routes, fail-closed middleware, delete guards
│   │   ├── auth.ts               # TOTP CSV, lockout, replay guard, JWT HS256, CSRF
│   │   ├── upload.ts             # Magic-byte validation (JPG/PNG/WebP), 5MB, R2 put
│   │   ├── publish.ts            # Raw snapshot → Deploy Hook, retry-deploy
│   │   ├── logger.ts             # Structured JSON logger theo LOG_LEVEL
│   │   └── types.ts
│   └── public/admin/
│       ├── index.html
│       ├── app.js
│       ├── styles.css
│       └── vendor/alpine.min.js  # Alpine.js vendored (không dùng CDN)
└── storefront/
    ├── package.json
    ├── tsconfig.json
    ├── astro.config.mjs
    ├── .env.example
    ├── public/
    │   ├── favicon.svg
    │   └── placeholder-product.svg
    └── src/
        ├── site.config.ts        # Cấu hình tên shop, SEO, logo, favicon, OG mặc định
        ├── styles/global.css
        ├── lib/catalog.ts        # Fetch snapshot & tính giá min / % giảm / hết hàng lúc build
        ├── layouts/BaseLayout.astro
        ├── components/
        │   ├── ProductCard.astro
        │   └── ShareButton.astro
        └── pages/
            ├── index.astro
            ├── catalog.json.ts
            ├── san-pham/[slug].astro
            └── 404.astro
```

Mỗi thư mục (`worker/`, `storefront/`, `scripts/`) **độc lập hoàn toàn** (không dùng npm workspaces, không dùng `shared/tokens.css`, không có script prebuild).

## 1. Sinh mã 2FA TOTP

```bash
cd scripts
npm install
node gen-totp.mjs --count 1 --issuer "MyShop" --label "admin"
```

Quét mã QR bằng Google Authenticator / Bitwarden / 1Password. Copy dòng CSV cuối cùng để dùng cho biến `TOTP_SECRETS`. Script không ghi bất kỳ file nào ra đĩa.

## 2. Cấu hình & Deploy Worker (`worker/`)

```bash
cd worker
npm install
cp wrangler.toml.example wrangler.toml
cp .dev.vars.example .dev.vars
```

1. Tạo D1 database và R2 bucket trên Cloudflare:
   ```bash
   npx wrangler d1 create shop-cms-db
   npx wrangler r2 bucket create shop-cms-images
   ```
   Điền `database_id` vào `worker/wrangler.toml`, gắn Custom Domain cho R2 bucket và cập nhật `R2_PUBLIC_URL`, `ADMIN_ORIGIN`, `LOG_LEVEL`.
2. Khởi tạo schema:
   ```bash
   npm run db:init:local   # Dev local
   npm run db:init:remote  # Production
   ```
3. Đặt secrets (fail-closed: thiếu `TOTP_SECRETS` hoặc `JWT_SECRET` thì toàn bộ route admin trả HTTP `503`):
   ```bash
   npx wrangler secret put TOTP_SECRETS
   npx wrangler secret put JWT_SECRET
   npx wrangler secret put BUILD_API_KEY
   npx wrangler secret put PAGES_DEPLOY_HOOK_URL
   ```
4. Deploy:
   ```bash
   npm run typecheck
   npm run deploy
   ```

Admin truy cập tại `https://<ADMIN_DOMAIN>/admin/` (truy cập `/` tự redirect `302` về `/admin/`).

## 3. Cấu hình & Deploy Storefront (`storefront/`)

1. Chỉnh tên shop, mô tả SEO, logo, favicon và ảnh OG mặc định trong `storefront/src/site.config.ts` và đặt ảnh trong `storefront/public/`.
2. Trên **Cloudflare Pages**:
   - **Root directory:** `storefront`
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
   - **Environment Variables:**
     - `WORKER_API_URL`: `https://<ADMIN_DOMAIN>`
     - `BUILD_API_KEY` *(Secret — KHÔNG có tiền tố `PUBLIC_`)*: trùng khớp với Worker
     - `SITE_URL`: `https://<SHOP_DOMAIN>`
3. Tạo **Deploy Hook** trong Cloudflare Pages settings và dán URL vào secret `PAGES_DEPLOY_HOOK_URL` trên Worker.

## Biến `LOG_LEVEL`

Hỗ trợ `debug`, `info` (mặc định), `warn`, `error`. Log được xuất dạng JSON một dòng, không bao giờ ghi secrets, cookie phiên hay URL Deploy Hook.
