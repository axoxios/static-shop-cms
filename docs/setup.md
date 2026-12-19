# Cài đặt & Triển khai lần đầu

> Yêu cầu **Node ≥ 22** (xem `.nvmrc`). Mọi thư mục đều có lockfile — dùng `npm ci` để cài đúng phiên bản đã khóa.
> Sau khi deploy xong, làm theo [Quy trình phát hành](release.md) cho các lần sau, và đọc [Sao lưu & Khôi phục](backup-restore.md) (có `npm run restore:drill` diễn tập khôi phục).

## 1. Chuẩn bị Cloudflare

1. Tạo tài khoản Cloudflare và xác nhận đã gắn phương thức thanh toán để kích hoạt **R2** (vẫn nằm trong gói Free 10 GB nếu dưới hạn mức).
2. Cài dependency cho từng thư mục độc lập:
   ```bash
   cd scripts && npm ci
   cd ../worker && npm ci
   cd ../storefront && npm ci
   cd ../ && npm ci
   ```

## 2. Sinh mã 2FA TOTP

```bash
cd scripts
node gen-totp.mjs --count 1 --issuer "MyShop" --label "admin"
```

Quét mã QR bằng Google Authenticator, Bitwarden hoặc 1Password. Copy dòng CSV cuối cùng để nạp vào `TOTP_SECRETS`. Script không ghi file nào ra đĩa.

Nếu có 2 thiết bị hoặc 2 admin, dùng `--count 2` để sinh sẵn 2 secret phân tách bằng dấu phẩy.

## 3. Tạo D1, R2 và cấu hình Worker

```bash
cd worker
cp wrangler.toml.example wrangler.toml
npx wrangler d1 create shop-cms-db
npx wrangler r2 bucket create shop-cms-images
```

1. Dán `database_id` vào `worker/wrangler.toml`.
2. Trên dashboard Cloudflare R2, gắn **Custom Domain** cho bucket `shop-cms-images` (VD: `https://media.example.com`).
3. Cập nhật `R2_PUBLIC_URL`, `ADMIN_ORIGIN` (VD: `https://admin.example.com`) và `LOG_LEVEL` (`info` cho prod) trong `worker/wrangler.toml`.
4. Áp dụng migrations lên D1 production:
   ```bash
   npm run db:migrate:remote
   ```
5. Đặt secrets bắt buộc trên Worker:
   ```bash
   npx wrangler secret put TOTP_SECRETS
   npx wrangler secret put JWT_SECRET
   npx wrangler secret put BUILD_API_KEY
   npx wrangler secret put PAGES_DEPLOY_HOOK_URL
   ```
   _(Có thể tạo tạm `PAGES_DEPLOY_HOOK_URL` sau Bước 4 rồi cập nhật lại.)_
6. Kiểm tra TypeScript, test và deploy:
   ```bash
   npm run typecheck
   npm test
   npm run deploy
   ```

## 4. Cấu hình & Deploy Storefront trên Cloudflare Pages

1. Chỉnh tên shop, mô tả SEO, logo, favicon và ảnh OG mặc định trong `storefront/src/site.config.ts` (và thay file tương ứng trong `storefront/public/`).
2. Trên Cloudflare Pages, kết nối Git repo với thông số:
   - **Root directory:** `storefront`
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
3. Thêm biến môi trường trên Pages:
   - `WORKER_API_URL`: `https://admin.example.com`
   - `BUILD_API_KEY` _(Secret — **không** thêm tiền tố `PUBLIC_`)_: trùng khớp với Worker
   - `SITE_URL`: `https://shop.example.com`
   - `NODE_VERSION`: `22`
4. Vào mục **Settings → Builds & deployments → Deploy hooks**, tạo 1 hook cho nhánh `main`, copy URL và chạy:
   ```bash
   cd worker
   npx wrangler secret put PAGES_DEPLOY_HOOK_URL
   ```

## 5. Kiểm tra local trước khi deploy

```bash
# Worker
cd worker && npm run typecheck && npm test

# Storefront
cd ../storefront && npm run check && npm test

# Toàn hệ thống (root): lint + worker dev thật + build storefront + restore drill
cd .. && npm run lint && npm run integration
```

## 6. Kiểm tra sau khi deploy

1. Mở `https://<ADMIN_DOMAIN>/` → xác nhận tự chuyển `302` về `/admin/`.
2. Đăng nhập bằng mã 6 số từ app Authenticator.
3. Tạo 1 danh mục, 1 sản phẩm có ảnh và biến thể → bấm **Xem trước** → bấm **Xuất bản**.
4. Chờ 1–2 phút, mở `https://<SHOP_DOMAIN>/` kiểm tra trang chủ, tìm kiếm bỏ dấu, biến thể và link chia sẻ Zalo/Facebook.
