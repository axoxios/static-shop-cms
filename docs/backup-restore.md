# Sao lưu & Khôi phục (Backup & Restore)

Hệ thống chỉ có dữ liệu ở **Cloudflare D1** (catalog + snapshot) và **Cloudflare R2** (ảnh sản phẩm), không có dữ liệu người dùng hay lịch sử giá.

## 1. Sao lưu D1

Chạy định kỳ (hoặc trước khi sửa đổi lớn) từ thư mục `worker/`:

```bash
cd worker
npx wrangler d1 export shop-cms-db --remote --output=./backup-$(date +%Y%m%d).sql
```

File backup `.sql` chứa toàn bộ danh mục, sản phẩm, biến thể, thông số, snapshot hiện tại và metadata. Nên lưu ở nơi riêng tư, **không** commit vào Git repo công khai.

## 2. Khôi phục D1

1. Khôi phục vào database mới hoặc ghi đè database hiện tại (kiểm tra kỹ trước khi chạy trên prod):
   ```bash
   cd worker
   npx wrangler d1 execute shop-cms-db --remote --file=./backup-YYYYMMDD.sql
   ```
2. Sau khi khôi phục, vào Admin → bấm **Xuất bản** (hoặc **Thử lại build**) để storefront Astro rebuild theo dữ liệu mới.

## 3. Sao lưu & Dọn ảnh R2

- Hệ thống **không bao giờ tự xóa** object trên R2, nên ảnh đã tải lên luôn tồn tại trừ khi xóa tay.
- Có thể đồng bộ bucket R2 về máy bằng `rclone` hoặc AWS CLI (cấu hình endpoint S3 của Cloudflare R2) để lưu bản dự phòng offline.
- Với quy mô `< 50` sản phẩm, dung lượng ảnh thường chỉ vài chục MB (nằm rất xa hạn mức Free 10 GB). Nếu muốn dọn ảnh thừa, hãy đối chiếu key trên bảng `product_images` và `product_variants` trước khi xóa tay trên dashboard R2.

## 4. Sao lưu cấu hình & thương hiệu

- `storefront/src/site.config.ts`, `storefront/public/*`, `worker/wrangler.toml.example` được quản lý trực tiếp bằng Git.
- Lưu trữ an toàn bộ `TOTP_SECRETS` (hoặc backup trong trình quản lý mật khẩu) để tránh mất quyền truy cập khi đổi điện thoại.
