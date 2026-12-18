# Cài đặt & Triển khai lần đầu

1. Cài dependency cho từng thư mục: `scripts/`, `worker/`, `storefront/` (`npm install` độc lập).
2. Sinh TOTP secret: `cd scripts && node gen-totp.mjs --count 1 --issuer "MyShop" --label "admin"`.
3. Tạo D1 (`npx wrangler d1 create shop-cms-db`), R2 (`npx wrangler r2 bucket create shop-cms-images`) + gắn Custom Domain.
4. Copy `worker/wrangler.toml.example` → `worker/wrangler.toml`, điền `database_id`, `R2_PUBLIC_URL`, `ADMIN_ORIGIN`, `LOG_LEVEL`, chạy `npm run db:init:remote`.
5. Đặt secrets Worker: `TOTP_SECRETS`, `JWT_SECRET`, `BUILD_API_KEY`, `PAGES_DEPLOY_HOOK_URL`, rồi `npm run typecheck && npm run deploy`.
6. Trên Cloudflare Pages: Root directory `storefront`, Build command `npm run build`, Output directory `dist`, thêm `WORKER_API_URL`, `BUILD_API_KEY` (Secret, **không** tiền tố `PUBLIC_`), `SITE_URL`. Tạo Deploy Hook dán vào Worker.
