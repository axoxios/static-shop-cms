# Xác thực & Bảo mật

## Fail-closed (không có chế độ bỏ qua auth)

- Hệ thống **không có** cờ `ALLOW_NO_AUTH`.
- Nếu `TOTP_SECRETS` (sau khi trim/lọc CSV) rỗng hoặc thiếu `JWT_SECRET`, mọi request tới `/api/admin/*` và `/api/auth/login` đều trả HTTP **`503 Service Unavailable`**.
- Khi chạy dev local bắt buộc tạo `worker/.dev.vars` với secret thật.

## Cơ chế TOTP & JWT

- `TOTP_SECRETS`: hỗ trợ nhiều secret Base32 phân tách bằng dấu phẩy (RFC 6238, SHA-1, 6 chữ số, chu kỳ 30 giây, dung sai `±1` step).
- **Chống brute-force:** nhập sai 5 lần liên tiếp → khóa đăng nhập 5 phút (`login_fail_count`, `login_locked_until` trong bảng `meta`).
- **Chống replay:** lưu `last_used_totp_step` trong bảng `meta`; một mã OTP đã dùng sẽ bị từ chối cho tới step tiếp theo.
- **Session JWT:** ký `HS256` bằng Web Crypto API, lưu trong cookie `session` với cờ `HttpOnly; SameSite=Lax; Max-Age=86400` (thêm `Secure` khi chạy HTTPS).

## Bảo vệ API & Nội dung

- **CSRF Origin:** mọi request `POST`/`PUT`/`DELETE` trên `/api/admin/*` phải có header `Origin` khớp chính xác `ADMIN_ORIGIN`, nếu không trả `403`.
- **Build API:** `GET /api/build/catalog` yêu cầu header `x-api-key` khớp `BUILD_API_KEY` (so sánh constant-time). Tuyệt đối **không** đặt tiền tố `PUBLIC_` cho `BUILD_API_KEY` trên Cloudflare Pages.
- **Upload ảnh:** kiểm tra magic bytes trực tiếp phía Worker (chỉ nhận JPG, PNG, WebP), giới hạn `5 MB/ảnh`, từ chối SVG.
- **Chống Stored XSS:** mọi nội dung do admin nhập (`description`, `specs`, `variant.name`) được render dạng plain-text (`{val}`, `x-text`) kết hợp `white-space: pre-line`.
- **Logging:** biến `LOG_LEVEL` (`debug` | `info` | `warn` | `error`) điều khiển log JSON; code không ghi secrets, cookie hay URL Deploy Hook ra log.

## Đổi secret định kỳ

- **Đổi `JWT_SECRET`:** chạy `npx wrangler secret put JWT_SECRET`. Toàn bộ phiên đăng nhập cũ sẽ tự hết hiệu lực.
- **Đổi `BUILD_API_KEY`:** cập nhật đồng thời trên Worker (`wrangler secret put BUILD_API_KEY`) và Cloudflare Pages rồi deploy lại Pages.
- **Đổi `TOTP_SECRETS`:** sinh bộ secret mới bằng `scripts/gen-totp.mjs`, quét QR vào thiết bị mới, rồi chạy `npx wrangler secret put TOTP_SECRETS`.

## Xử lý khi mất thiết bị 2FA

1. Chạy `node scripts/gen-totp.mjs --count 1` trên máy cá nhân.
2. Quét mã QR vào thiết bị mới.
3. Chạy `npx wrangler secret put TOTP_SECRETS` với chuỗi secret mới (nếu muốn vô hiệu hóa thiết bị cũ thì bỏ secret cũ khỏi chuỗi CSV).
4. Đăng nhập lại tại `/admin/`. _(Nếu đồng thời muốn đăng xuất mọi phiên đang mở, đổi luôn `JWT_SECRET`.)_
