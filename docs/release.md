# Quy trình phát hành (Release)

Dự án phát hành theo SemVer. Toàn bộ công cụ release nằm ở thư mục gốc (`scripts/release.mjs`) và không tự push — mọi thao tác đẩy lên remote bạn tự thực hiện.

## 1. Điều kiện trước release

Chạy đủ các bước sau và tất cả phải pass (đây cũng là các job của CI):

```bash
# Node ≥ 22 (xem .nvmrc), cài dependency bằng npm ci ở 4 thư mục
npm ci
(cd worker && npm ci)
(cd storefront && npm ci)
(cd scripts && npm ci)

# Root
npm run lint
npm run format:check

# Worker
(cd worker && npm run typecheck && npm test)

# Storefront
(cd storefront && npm run check && npm test)

# Toàn hệ thống (worker local + storefront build + restore drill)
npm run integration

# Diễn tập khôi phục riêng (script nằm trong worker/)
(cd worker && npm run restore:drill)
```

## 2. Quy trình phát hành

1. Cập nhật `CHANGELOG.md`: thêm heading đúng mẫu `## [X.Y.Z] - YYYY-MM-DD` ngay trên mục phiên bản cũ nhất, liệt kê thay đổi.
2. Commit tài liệu.
3. Chạy script release (đang ở branch `main`, worktree sạch):
   ```bash
   npm run release -- X.Y.Z
   ```
   Script kiểm tra: branch `main`, worktree sạch, CHANGELOG có heading `## [X.Y.Z] - YYYY-MM-DD`, tag chưa tồn tại. Sau đó: bump `version` trong `worker/package.json`, `storefront/package.json`, `scripts/package.json` → `npm install --package-lock-only` → commit `chore(release): vX.Y.Z` → tạo annotated tag `vX.Y.Z` → in sẵn lệnh push. **Script không tự push.**
4. Đẩy lên:
   ```bash
   git push origin main && git push origin vX.Y.Z
   ```
5. Workflow **Release Check** tự chạy khi push tag: xác nhận 3 `package.json` khớp version, CHANGELOG có heading.

## 3. Deploy

**Worker:**

```bash
cd worker
npm ci
npm run db:migrate:remote   # áp dụng migration mới (không bao giờ sửa migration đã phát hành)
npm run deploy
```

**Storefront:** deploy tự động khi push `main` (Pages build), hoặc thủ công:

```bash
cd storefront
npm ci
npm run build   # yêu cầu WORKER_API_URL, BUILD_API_KEY, SITE_URL trong env
```

Trên Cloudflare Pages đảm bảo có biến `WORKER_API_URL`, `BUILD_API_KEY` (secret), `SITE_URL` và `NODE_VERSION=22`.

**Storefront rebuild sau khi xuất bản:** bấm nút **Xuất bản** trong Admin (Worker gọi Deploy Hook) hoặc **Thử lại build** khi hook trước đó lỗi.

## 4. Smoke test sau deploy

1. `GET /api/health` trả `200`.
2. `/` redirect `302` về `/admin/`.
3. Đăng nhập TOTP thành công; sai mã bị `401`, sai liên tiếp bị khóa.
4. Tạo/sửa sản phẩm → Ảnh hiển thị → **Xuất bản** thành công.
5. Storefront sau khi rebuild: trang chủ, `/san-pham/<slug>/`, `/catalog.json`, `/robots.txt`, `/sitemap-index.xml` đều OK; thẻ `<img>` có `width`/`height`.

## 5. Rollback

- **Worker:** checkout tag/commit trước đó rồi deploy lại:
  ```bash
  git checkout vX.Y.Z   # hoặc commit trước
  cd worker && npm ci && npm run deploy
  ```
- **Pages:** rollback về deployment trước trong dashboard Cloudflare (Deployments → ⋯ → Rollback), hoặc revert commit + push.
- **Dữ liệu:** theo `docs/backup-restore.md` — export đầy đủ → import vào **D1 database trống mới**.
- **Lưu ý:** migration đã chạy **không tự rollback**; vì vậy migration chỉ thêm (additive) khi có thể (thêm cột/bảng/index), hạn chế đổi/xóa cột.

## 6. Lệnh local tương đương CI

`npm run integration` (alias của `bash scripts/integration.sh`) mô phỏng toàn bộ pipeline CI trên máy local: cấu hình worker tạm → migrate → chạy `wrangler dev` → build storefront fail-closed → build catalog rỗng → seed → build seeded → restore drill. Script tự khôi phục cấu hình local của bạn khi kết thúc.
