# Xử lý sự cố (Troubleshooting)

- **HTTP `503`:** Thiếu `TOTP_SECRETS` (Base32 hợp lệ) hoặc `JWT_SECRET` (< 32 ký tự).
- **HTTP `403`:** Header `Origin` không khớp `ADMIN_ORIGIN` (kiểm tra cả port và bỏ dấu `/` cuối).
- **HTTP `401`/`429` khi đăng nhập:** Mã TOTP đã dùng trong chu kỳ 30s hoặc sai 5 lần liên tiếp (khóa 5 phút).
- **HTTP `409` khi xóa:** Danh mục đang có SP hoặc ảnh đang được biến thể dùng — gỡ liên kết trước khi xóa.
- **Lỗi gọi cập nhật website:** Dữ liệu vẫn an toàn trong D1; kiểm tra `PAGES_DEPLOY_HOOK_URL`, chờ hết đếm ngược 30s và bấm **Thử lại cập nhật**.
- **Zalo/FB cache OG cũ:** Cache kéo dài 24–48h; khuyến nghị ảnh bìa JPG/PNG `1200×630`.
- **Debug chi tiết:** Đặt `LOG_LEVEL="debug"` rồi xem bằng `npx wrangler tail`.
