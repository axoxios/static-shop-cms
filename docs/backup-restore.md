# Sao lưu & Khôi phục (Backup & Restore)

Hệ thống chỉ có dữ liệu ở **Cloudflare D1** (catalog + snapshot) và **Cloudflare R2** (ảnh sản phẩm), không có dữ liệu người dùng hay lịch sử giá.

## 1. Sao lưu D1

Chạy định kỳ (hoặc trước khi sửa đổi lớn) từ thư mục `worker/`:

```bash
cd worker
npx wrangler d1 export shop-cms-db --remote --output=./backup-$(date +%Y%m%d).sql
```

File backup `.sql` là **export đầy đủ**: chứa cả schema (`CREATE TABLE`), toàn bộ dữ liệu và cả bảng `d1_migrations` (danh sách migration đã áp dụng). Nên lưu ở nơi riêng tư, **không** commit vào Git repo công khai.

## 2. Khôi phục D1

**Khôi phục CHỈ vào một D1 database trống** (database mới tạo, hoặc database đã xóa sạch toàn bộ bảng kể cả `d1_migrations`).

1. Tạo **D1 database trống mới** trên Cloudflare (Dashboard → Workers & Pages → D1 → Create), hoặc xóa toàn bộ bảng trong database hiện tại.
2. Import file backup (trỏ đúng `database_name`/`database_id` của DB đích trong `wrangler.toml` trước khi chạy):
   ```bash
   cd worker
   npx wrangler d1 execute shop-cms-db --remote --file=./backup-YYYYMMDD.sql
   ```
3. **Không** chạy `d1 migrations apply` trước khi import — export đầy đủ đã chứa schema và bảng `d1_migrations`, import xong là database đã "migrate đến đúng phiên bản".
4. Nếu dùng database mới, cập nhật `database_id` trong `wrangler.toml`.
5. Vào Admin → bấm **Xuất bản** (hoặc **Thử lại build**) để storefront Astro rebuild theo dữ liệu đã khôi phục.

> ⚠️ **Cảnh báo (đã kiểm chứng trên wrangler 4.176.0):** không thể import export đầy đủ vào database đã migrate. Mỗi lựa chọn đều fail:
>
> - Import trực tiếp → `UNIQUE constraint failed: d1_migrations.id`;
> - Export `--table` (chỉ schema của bảng chỉ định) vẫn bao gồm `CREATE TABLE` không có `IF NOT EXISTS` → `table ... already exists`;
> - Export `--no-schema` vẫn INSERT vào `d1_migrations` → `UNIQUE constraint failed`.
>
> Không có cờ nào của `d1 export`/`d1 execute` tránh được xung đột này — **bắt buộc dùng database trống**.

## 3. Diễn tập khôi phục

Script `npm run restore:drill` (trong `worker/`) tự diễn tập quy trình trên trên máy local, không chạm production:

1. **(A)** Sandbox tạm với DB local: apply migrations → chạy `worker/test/fixtures/seed.sql` → `d1 export` ra `backup.sql`.
2. **(B)** Sandbox thứ hai với **DB trống** (không apply migrations): import `backup.sql` bằng `d1 execute`.
3. So sánh số dòng từng bảng và nội dung bảng `meta` giữa A và B; lệch là fail (exit 1).

```bash
cd worker
npm run restore:drill          # exit 0 + bảng số dòng A = B
npm run restore:drill -- --keep  # giữ lại thư mục tạm để xem xét
```

Kết quả mong đợi: exit 0, bảng số dòng khớp nhau (categories 2, products 3, product_images 3, product_specs 1, product_variants 3, publish_snapshots 1, meta 5, d1_migrations 1).

Nên chạy: trước khi thay đổi lớn (đổi schema, nâng cấp wrangler), định kỳ (kèm sao lưu), và job integration trong CI.

## 4. Sao lưu & Dọn ảnh R2

- Hệ thống **không bao giờ tự xóa** object trên R2, nên ảnh đã tải lên luôn tồn tại trừ khi xóa tay.
- Có thể đồng bộ bucket R2 về máy bằng `rclone` hoặc AWS CLI (cấu hình endpoint S3 của Cloudflare R2) để lưu bản dự phòng offline.
- Với quy mô `< 50` sản phẩm, dung lượng ảnh thường chỉ vài chục MB (nằm rất xa hạn mức Free 10 GB). Nếu muốn dọn ảnh thừa, hãy đối chiếu key trên bảng `product_images` và `product_variants` trước khi xóa tay trên dashboard R2.

## 5. Sao lưu cấu hình & thương hiệu

- `storefront/src/site.config.ts`, `storefront/public/*`, `worker/wrangler.toml.example` được quản lý trực tiếp bằng Git.
- Lưu trữ an toàn bộ `TOTP_SECRETS` (hoặc backup trong trình quản lý mật khẩu) để tránh mất quyền truy cập khi đổi điện thoại.
