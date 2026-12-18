# Sao lưu & Khôi phục (Backup & Restore)

## 1. Sao lưu D1

```bash
cd worker
npx wrangler d1 export shop-cms-db --remote --output=./backup-$(date +%Y%m%d).sql
```

## 2. Khôi phục D1

```bash
cd worker
npx wrangler d1 execute shop-cms-db --remote --file=./backup-YYYYMMDD.sql
```

Sau khi khôi phục, vào Admin → bấm **Xuất bản** để storefront Astro rebuild theo dữ liệu mới.

## 3. Sao lưu & Dọn ảnh R2

Hệ thống **không bao giờ tự xóa** object trên R2. Với `< 50` sản phẩm, dung lượng thường chỉ vài chục MB. Nếu cần dọn tay trên dashboard R2, hãy đối chiếu key trong `product_images` và `product_variants` trước khi xóa.
