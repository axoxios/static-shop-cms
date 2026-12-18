# Xác thực & Bảo mật

- **Fail-closed:** Không có cờ `ALLOW_NO_AUTH`. Thiếu `TOTP_SECRETS` (Base32 hợp lệ) hoặc `JWT_SECRET` (`>= 32` ký tự) → mọi route admin trả HTTP `503`.
- **TOTP đa thiết bị:** Chống replay `last_used_totp_step:<index>` tách riêng theo từng secret bằng SQL atomic `UPDATE`; khóa 5 phút sau 5 lần nhập sai.
- **CSRF Origin:** Bắt buộc khớp `ADMIN_ORIGIN` cho `/api/auth/login`, `/api/auth/logout` và mọi mutation dưới `/api/admin/*`.
- **Session JWT:** Ký `HS256`, cookie `HttpOnly; SameSite=Lax; Max-Age=86400` (+ `Secure` trên HTTPS).
- **Xử lý mất thiết bị 2FA:** Chạy `node scripts/gen-totp.mjs --count 1`, quét QR vào thiết bị mới, cập nhật `wrangler secret put TOTP_SECRETS` (bỏ secret cũ nếu muốn thu hồi). Đổi luôn `JWT_SECRET` để đăng xuất mọi phiên đang mở.
