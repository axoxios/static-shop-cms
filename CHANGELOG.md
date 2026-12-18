# Changelog

Tất cả thay đổi đáng chú ý của dự án được ghi tại đây theo chuẩn [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-19

### Added
- `DECISIONS.md` khóa toàn bộ nguyên tắc kiến trúc, nghiệp vụ và bảo mật.
- `worker/schema.sql`: D1 schema idempotent (`categories`, `products` với `ON DELETE RESTRICT`, `product_images`, `product_specs`, `product_variants`, `publish_snapshots`, `meta`).
- `worker/`: Hono Worker gồm fail-closed TOTP CSV + JWT HS256 auth, kiểm tra magic bytes upload R2, luồng publish lưu snapshot trước rồi gọi Deploy Hook kèm `retry-deploy`, structured logger theo `LOG_LEVEL`.
- `worker/public/admin/`: Giao diện quản trị với Alpine.js 3.14.8 vendored (không CDN), cảnh báo SP thiếu ảnh không chặn xuất bản, chặn xóa danh mục/ảnh đang được tham chiếu, xem trước plain-text an toàn.
- `storefront/`: Astro 5 static storefront với `site.config.ts`, tìm kiếm bỏ dấu tiếng Việt phía client, tính `Giá từ {min}` / badge `-XX%` / `Hết hàng` lúc build, trang chi tiết sản phẩm có Open Graph tĩnh và nút Chia sẻ.
- `scripts/gen-totp.mjs`: Công cụ CLI local sinh TOTP secret Base32 + QR code trong terminal.
- Các file cấu hình mẫu: `worker/wrangler.toml.example`, `worker/.dev.vars.example`, `storefront/.env.example`, `.gitignore`, `.editorconfig`.
