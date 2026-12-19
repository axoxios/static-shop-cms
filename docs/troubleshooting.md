# Xử lý sự cố (Troubleshooting)

## 1. Admin trả HTTP `503` ("Chưa cấu hình bảo mật")

- **Nguyên nhân:** Auth luôn **fail-closed**. Thiếu `TOTP_SECRETS` hoặc `JWT_SECRET` (hoặc `TOTP_SECRETS` rỗng sau khi trim).
- **Khắc phục:**
  - Local: tạo `worker/.dev.vars` từ `.dev.vars.example` và điền đủ 2 biến.
  - Production: chạy `npx wrangler secret put TOTP_SECRETS` và `npx wrangler secret put JWT_SECRET`.

## 2. Lưu/xóa trong Admin bị HTTP `403` ("Origin không hợp lệ")

- **Nguyên nhân:** Header `Origin` từ trình duyệt không khớp biến `ADMIN_ORIGIN` trong `worker/wrangler.toml` (hoặc `.dev.vars`).
- **Khắc phục:** Kiểm tra chính xác giao thức, domain và port (không có dấu `/` ở cuối), ví dụ local là `http://127.0.0.1:8787`, prod là `https://admin.example.com`.

## 3. Đăng nhập TOTP báo lỗi `401` hoặc `429`

- **Mã đã sử dụng (`401`):** cơ chế chống replay chặn dùng lại mã trong cùng chu kỳ 30 giây. Chờ mã mới trên app rồi đăng nhập lại.
- **Sai liên tiếp (`429`):** nhập sai 5 lần bị khóa tạm 5 phút. Chờ hết thời gian hiển thị trên thông báo.
- **Lệch giờ thiết bị:** bật tự động đồng bộ giờ trên điện thoại (TOTP có dung sai `±1` step / 30s).

## 4. Báo lỗi `"Danh mục đang có N sản phẩm"` hoặc `"Ảnh đang được N biến thể dùng"`

- Đây là hành vi bảo vệ có chủ đích (HTTP `409`): hệ thống không tự gán `NULL` hay tự gỡ ảnh của biến thể.
- Gỡ liên kết sản phẩm/biến thể trước rồi thực hiện xóa lại.

## 5. Xuất bản lưu snapshot xong nhưng lỗi Deploy Hook

- Snapshot đã được lưu an toàn trong D1 (không bị rollback).
- Kiểm tra `PAGES_DEPLOY_HOOK_URL` trên Worker, sau đó bấm nút **Thử lại build** trên thanh trên cùng của Admin (sau cooldown `30 giây`).
- Để xem log build Astro, mở **Cloudflare Dashboard → Workers & Pages → project Pages → Deployments**.

## 6. Ảnh mới không hiển thị trên storefront

- Kiểm tra `R2_PUBLIC_URL` trong `worker/wrangler.toml` có trỏ đúng Custom Domain của R2 bucket hay không.
- Nếu sản phẩm chưa có ảnh, storefront tự hiển thị `/placeholder-product.svg`.

## 7. Chia sẻ link lên Zalo / Facebook vẫn hiện ảnh hoặc tiêu đề cũ

- Zalo và Facebook cache thẻ Open Graph từ `24–48 giờ`.
- Khuyến nghị dùng ảnh bìa JPG/PNG kích thước `1200×630` và chờ cache làm mới (hoặc dùng Facebook Sharing Debugger để scrape lại).

## 8. Bật log chi tiết để debug Worker

- Đặt `LOG_LEVEL = "debug"` trong `worker/.dev.vars` (hoặc `wrangler.toml`) và xem log JSON bằng `npx wrangler tail`. Nhớ đổi lại `LOG_LEVEL = "info"` trên production khi debug xong.

## 9. Build storefront báo thiếu `WORKER_API_URL` / `BUILD_API_KEY` / `SITE_URL`

- Thông báo: `[catalog] Missing required WORKER_API_URL or BUILD_API_KEY. Refusing to deploy an empty storefront.` / `[BaseLayout] Missing required SITE_URL environment variable for canonical/OG tags.` / `[robots.txt] Missing required SITE_URL environment variable.`
- **Nguyên nhân:** thiếu biến môi trường khi build. Đây là **fail-closed có chủ đích** — không có fallback, build phải thất bại thay vì xuất bản site rỗng hoặc thiếu canonical.
- **Khắc phục:** kiểm tra biến trên Cloudflare Pages (`WORKER_API_URL`, `BUILD_API_KEY` secret, `SITE_URL`, `NODE_VERSION=22`); local thì đặt trong `storefront/.env` (xem `.env.example`) hoặc shell env.

## 10. Restore backup báo `UNIQUE constraint failed: d1_migrations.id` hoặc `table ... already exists`

- **Nguyên nhân:** đang import **export đầy đủ** (chứa schema + `d1_migrations`) vào database **đã migrate**. Mọi biến thể cờ của `d1 export/execute` (`--table`, `--no-schema`) đều vẫn xung đột.
- **Khắc phục:** khôi phục vào **D1 database trống** (mới tạo hoặc đã xóa sạch mọi bảng). Chi tiết trong [Sao lưu & Khôi phục](backup-restore.md). Diễn tập quy trình này: `cd worker && npm run restore:drill`.

## 11. Sitemap không được tạo

- Log: `[@astrojs/sitemap] The Sitemap integration requires the site astro.config option. Skipping.`
- **Nguyên nhân:** thiếu `SITE_URL` khi build (astro.config không set được `site`).
- **Khắc phục:** đặt `SITE_URL` trong shell env hoặc `storefront/.env` rồi build lại.

## 12. `npm run restore:drill` fail

- Đọc output: script in bảng số dòng/meta lệch giữa DB A (gốc) và DB B (khôi phục) khi so sánh fail (exit 1).
- Chạy `npm run restore:drill -- --keep` để giữ thư mục tạm, tự kiểm tra `backup.sql` và 2 sandbox.
- Kiểm tra wrangler ≥ 4 và `worker/migrations/` còn nguyên (drill apply migrations từ chính thư mục đó).
