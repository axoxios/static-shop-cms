# Plan triển khai: Redesign Storefront Gỗ — Xưởng Gỗ Sơn Hải

**Spec:** `docs/superpowers/specs/2026-12-20-wood-furniture-redesign-design.md` (v1.5). Spec là nguồn quyết định. Plan này chỉ nêu cách làm, không đổi quyết định nào trong spec mục 8.1.
**Nhánh:** `feat/wood-furniture-redesign` (HEAD `5d27f00`)
**Căn cứ:** `origin/main` = `0398961` = merge-base của nhánh (đo 20/12/2026).
**Trạng thái:** Plan, chưa thực thi. Chưa có builder check độc lập (spec 8.4).

---

## 1. Mục tiêu và phạm vi

- Thực thi redesign theo spec v1.5, đúng 7 pha của spec mục 8.5.
- Mỗi pha qua cổng riêng trước khi sang pha sau.
- Ngoài phạm vi: thêm dependency, Tailwind, sửa `worker/**`, sửa `storefront/src/lib/catalog.ts` và `env.ts` (spec mục 6.4), tạo ảnh mới, viết slogan hay nội dung marketing, đồng bộ bộ lọc lên URL, push, merge vào `main`.
- Quy ước đường dẫn trong plan: `storefront/...` là đường dẫn từ root repo.

---

## 2. Điều kiện tiên quyết

### 2.0 Điều kiện duyệt spec

Spec đang ở trạng thái **Chờ duyệt** (spec mục 8.4). Plan này được viết trước khi chủ shop duyệt. **Không bắt đầu pha 1** cho đến khi chủ sản phẩm xác nhận spec v1.5, trừ các bước đọc và chạy gate baseline. Spec 8.4 cũng khuyến nghị một builder check độc lập trước khi triển khai. Plan không tự coi đó là đã làm.

### 2.1 Nhánh và cây làm việc

```bash
cd D:/static-shop-cms
git branch --show-current    # phải là feat/wood-furniture-redesign
git status --short           # phải rỗng trước khi bắt đầu mỗi pha
```

### 2.2 Dependency

Đã có `node_modules` ở root, `storefront/`, `worker/` (kiểm 20/12/2026). Chạy lại khi lockfile đổi:

```bash
npm ci                       # root
(cd storefront && npm ci)
(cd worker && npm ci)        # chỉ cần cho scripts/integration.sh
```

Node 22 (`.nvmrc` = `22`, root `package.json` `engines.node` `>=22`).

### 2.3 Baseline (đo 20/12/2026, trước mọi thay đổi)

| Gate | Lệnh | Kết quả đo |
|---|---|---|
| Lint | `npm run lint` (root) | exit 0 |
| Format | `npm run format:check` (root) | exit 0 |
| Astro check | `npm run check` (`storefront/`) | exit 0, 0 errors, 0 warnings, 1 hint: `ShareButton.astro:30` (`document.execCommand` deprecated) |
| Test | `npm test` (`storefront/`) | 3 file, 19 test đều pass |

Quy tắc cổng chung cho mọi pha:
- Bốn lệnh trên đều exit 0.
- Số test không giảm so với pha trước. Pha 3 thêm test mới.
- Số hint không tăng. Hint `execCommand` là có sẵn và không thuộc phạm vi gỡ, nên vẫn được giữ.

Ghi chú: memory cũ của repo có nhắc một lỗi lint cần sửa. Trên nhánh hiện tại `npm run lint` không báo lỗi nào, nên plan không có bước sửa lint.

### 2.4 Biến môi trường

- `storefront/.env.example` (đã track) là mẫu, gồm `WORKER_API_URL`, `BUILD_API_KEY`, `SITE_URL`.
- Fail-closed (giữ nguyên):
  - Thiếu `WORKER_API_URL` hoặc `BUILD_API_KEY`: `storefront/src/lib/catalog.ts:146-150` ném lỗi.
  - Thiếu `SITE_URL`: `storefront/src/layouts/BaseLayout.astro:25-27` ném lỗi.
- Không tạo `storefront/.env` để commit. Với pha 1 đến 3 chỉ chạy các gate check và test, không chạy build. Nếu `npm run check` báo lỗi liên quan đến biến môi trường, dừng và ghi lại lỗi.
- Build thủ công (Git Bash) cần worker đang chạy. Cách đơn giản nhất là dùng `scripts/integration.sh` (mục 2.5). Để kiểm trạng thái rỗng, dùng stub ở mục 2.6.

### 2.5 Build `empty` và `seeded` bằng `scripts/integration.sh`

Chạy bằng Git Bash:

```bash
cd D:/static-shop-cms
bash scripts/integration.sh
```

Script này (đã kiểm `scripts/integration.sh:1-127`):
- Backup `worker/wrangler.toml`, `worker/.dev.vars`, `storefront/.env` (`scripts/lib/integration-files.sh`), ghi đè tạm, và khôi phục khi thoát.
- Chạy `wrangler dev` cổng `8787`.
- Build không có `BUILD_API_KEY` và kỳ vọng build thất bại (fail-closed, `integration.sh:97-107`).
- Build `empty`, rồi `node scripts/ci-assert.mjs empty storefront/dist` (`integration.sh:109-113`).
- Seed D1 local, build `seeded`, rồi `node scripts/ci-assert.mjs seeded storefront/dist` (`integration.sh:115-121`).
- Chạy `npm run restore:drill` trong `worker/` (`integration.sh:123-125`).

Điều kiện trước khi chạy:
- Không có `wrangler dev` nào đang giữ cổng `8787`.
- Ba file ở trên không có thay đổi chưa commit.

Sau khi script kết thúc, `storefront/dist/` là bản `seeded`. Kiểm: `grep -c "Áo thun cotton" storefront/dist/san-pham/ao-thun/index.html` phải ≥ 1.

Trên Windows, nếu script bị ngắt giữa chừng, kiểm `git status`. Nếu còn `*.integration-bak` hoặc `wrangler.toml` lạ, khôi phục bằng cách đối chiếu với `git` trước khi làm tiếp.

### 2.6 Stub catalog cho trạng thái rỗng (ngoài repo, không commit)

Dùng để kiểm `empty` và "danh mục rỗng" thủ công, khi không muốn seed D1. Tạo file `D:/scratch/catalog-stub.mjs`, ngoài repo:

- Lắng nghe `127.0.0.1:8790`.
- Với `GET /api/build/catalog`: nếu header `x-api-key` khác `stub-key`, trả `401`. Nếu đúng, trả JSON theo `STUB_MODE`:
  - `STUB_MODE=empty`: `{"version":1,"generated_at":"2026-12-20T00:00:00.000Z","categories":[],"products":[]}`
  - `STUB_MODE=no-products`: `categories` là `[{"id":"cat-trong","name":"Danh mục trống","slug":"danh-muc-trong","sort_order":0}]` và `products` là `[]`. Kiểm `#empty-catalog` và không có `.filter-bar` (spec #68).
  - `STUB_MODE=sparse-category`: `categories` là `[{"id":"cat-a","name":"Có hàng","slug":"co-hang","sort_order":0},{"id":"cat-b","name":"Chưa có hàng","slug":"chua-co-hang","sort_order":1}]`. `products` có một sản phẩm thuộc `cat-a` (`category_id: "cat-a"`), không có sản phẩm nào thuộc `cat-b`. Kiểm chip "Chưa có hàng" bị ẩn (spec #49).
- Build với `WORKER_API_URL=http://127.0.0.1:8790 BUILD_API_KEY=stub-key SITE_URL=https://shop.example.test npm run build` trong `storefront/`.
- Xem kết quả bằng `npx astro preview` trong `storefront/` (cổng 4321).

### 2.7 Dữ liệu seed để kiểm thủ công

Lấy từ `worker/test/fixtures/seed.sql`:

| Sản phẩm | Slug | Danh mục | Giá hiển thị (`displayMinPrice`) | Ghi chú |
|---|---|---|---|---|
| Áo thun cotton | `ao-thun` | Áo (`ao`) | 140.000 (biến thể Xanh - L) | Giá gạch 200.000, giảm 30%, có biến thể |
| Mũ lưỡi trai | `mu-luoi-trai` | Phụ kiện (`phu-kien`) | 90.000 | `effectiveOutOfStock` = true (đã kiểm bằng `ci-assert.mjs:101`) |
| Sản phẩm ẩn | `san-pham-an` | (không có) | — | `hidden`, không xuất hiện |

Bộ lọc giá: 140.000 thuộc `3to10`, 90.000 thuộc `lt3`.

### 2.8 Đối chiếu `origin/main` trước merge

Plan này không merge. Trước khi merge (sau pha 7, hoặc khi chủ shop đồng ý), chạy:

```bash
git fetch origin
git rev-parse --short origin/main    # hiện là 0398961
```

Nếu khác `0398961`, rebase nhánh lên `origin/main` trước khi merge (spec 8.3). Hiện tại không cần rebase.

---

## 3. Quyết định của người viết plan

Các điểm dưới đây spec chưa quyết định đủ để thực thi. Đây là quyết định của người viết plan. Chủ sản phẩm có thể đảo, khi đó cập nhật plan và ghi vào spec.

| # | Vấn đề | Quyết định | Lý do |
|---|---|---|---|
| D1 | Link neo nằm ở header, nhưng header ở `BaseLayout` dùng chung | `BaseLayout` nhận prop `navLinks: { href: string; label: string }[]`, mặc định `[]`. `index.astro` truyền các link theo điều kiện spec 5.2 | Không tạo header riêng cho trang chủ |
| D2 | Spec không ghi nhãn link nav | `Không gian sống` (`#khong-gian`), `Sản phẩm` (`#san-pham`), `Câu chuyện` (`#cau-chuyen`) | Nhãn mô tả, không phải slogan |
| D3 | Trạng thái chip có cả `aria-pressed` lẫn class `.active` | `aria-pressed` là nguồn duy nhất. CSS chọn `.chip[aria-pressed='true']`. Pha 1 giữ thêm `.chip.active` để trang còn hoạt động đến pha 5, pha 5 bỏ `.active` | Một nguồn trạng thái |
| D4 | Giá trị select không khớp kiểu trong `filter.ts` | `#price-select` có value là `PriceBucket` (`all`, `lt3`, `3to10`, `10to20`, `gte20`). `#sort-select` có value là `SortKey` (`default`, `price_asc`, `price_desc`). Thay `newest` ở `index.astro:23` | Không có bảng ánh xạ thứ hai |
| D5 | Spec không ghi nhãn "Đang lọc" và nút xóa | Chip có `data-category-name`, thẻ Không gian sống có `data-space-title`. Nhãn `Đang lọc: {tên}`. Nút `Xóa` có `aria-label="Xóa nhãn lọc"` | Đủ dữ liệu để hiển thị nhãn mà không tra API |
| D6 | Toast cần `role="status"` luôn có trong DOM | Toast có `role="status" aria-live="polite"`, nội dung ban đầu rỗng để không bị đọc khi tải trang. Bỏ `hidden` tại `ShareButton.astro:13` | Spec 6.2, #45, #57 |
| D7 | Markup hero nằm ở pha 5 hay pha 7 | Markup hero có điều kiện và CSS hero, `.btn-*` đều nằm ở pha 5, cùng lúc với markup. Pha 7 chỉ điền config và asset | Spec 6.1 mục 3 mô tả hero là phần của trang chủ. P0 để trống nên hero không render (#56). `.btn-*` được pha 6 dùng lại nên pha 5 phải có sẵn |
| D8 | Spec không gán pha cho `#khong-gian`, `#cau-chuyen`, cam kết, tagline | Đặt ở `index.astro` pha 5. Tagline hiển thị ngay dưới H1 trong `#san-pham`. Thứ tự: hero, `#khong-gian`, `#san-pham`, `#cau-chuyen`, cam kết, footer | Spec 6.1 mục 4, 5, 6 |
| D9 | Announcement, footer, `pageClass`, script cờ `js`, `--header-h` | Pha 4, vì cùng sửa `BaseLayout.astro` (spec 6.4) | Sửa một file một lần |
| D10 | Spec mục 6.1 mục 5 ghi "ẩn" khi `products: []` | Khi `products.length === 0`, pha 5 không render `.filter-bar` và `#product-grid`, render `#empty-catalog` ("Chưa có sản phẩm để hiển thị.", không có nút). `#empty-state` (có nút "Xóa bộ lọc") chỉ dùng khi lọc ra 0 sản phẩm | Render có điều kiện đạt kết quả như "ẩn" mà không cần JS. **Lệch id so với spec** (spec 6.1 mục 5 và #68 dùng `#empty-state`; plan tách `#empty-catalog` để không lẫn nút "Xóa bộ lọc"). Hành vi quan sát được giống spec. Nếu cần đúng id, gộp hai thẻ (xem R15) |
| D11 | Catalog lỗi phía client (spec #48) | Script ẩn `.filter-bar` và `#khong-gian` bằng thuộc tính `hidden`. Cần `[hidden]` ở pha 1 để có hiệu lực | Spec 6.1 mục 5, #48 |
| D12 | Bo góc: spec nói "mọi control và thẻ" | `--radius` cho chip, nút, ô tìm kiếm, select, thẻ, toast, `.price-box`, `.thumb-btn`, `.share-btn`, `.variant-btn`. Badge (`.badge-discount`, `.badge-oos`, `.price-badge`) giữ 4px | Badge không phải control hay thẻ |
| D13 | Shadow và nền badge hết hàng | Dùng `rgba(41,40,32,...)` trực tiếp, đúng spec 4.3. Không thêm token | Spec #38 không cho token ngoài bảng 4.1 |
| D14 | Spec nói "đường kẻ 2px dưới H2" nhưng không có CSS | `.section-card h2 { display: inline-block; padding-bottom: 6px; border-bottom: 2px solid var(--accent); }` | Đường kẻ bám theo độ rộng chữ |
| D15 | Font serif áp cho đâu | `--font-serif` áp cho `.brand-link`, `.detail-title`, `.section-card h2`, `.hero-title` | Spec 4.4 nói "tiêu đề" và không liệt kê |
| D16 | Thẻ Không gian sống có trường `image` tùy chọn | Trường `image` có trong type nhưng P0 không render, vì không có dữ liệu và không có kích thước khai báo (CLS) | YAGNI |
| D17 | Chiều cao header ở 375px khi có thêm hàng nav | Không đổi thiết kế. Đo và ghi chiều cao. Nếu `--header-h` lớn hơn 140px ở 375px, dừng và hỏi chủ sản phẩm trước khi tiếp tục | Spec 4.2 ước 100px, chưa tính hàng nav. Xem mục 5, R6 |
| D18 | Thanh CTA dùng font bao nhiêu | Giá trong `.cta-price` là 16px, weight 600, `--primary`. Dòng "Đang xem" 14px, `--muted-text`. Cả hai `nowrap` và ellipsis (spec #76) | Spec không nêu cỡ. Cỡ này làm chiều cao thanh CTA ≤ 120px (#59) |
| D19 | Nút "Xóa bộ lọc" trong empty state | Class `btn-outline` | Nút phụ, không phải CTA chính |
| D20 | Cùng một class cho hai select | Cả `#price-select` và `#sort-select` dùng class `.sort-select` (giữ class hiện có, không đổi tên) | Ít thay đổi nhất |
| D21 | Thẻ Không gian sống là nút hay link | `<button type="button">`, vì bấm đặt bộ lọc và cuộn, không điều hướng | Đúng ngữ nghĩa |
| D22 | og:image của trang chi tiết | `ogImage={product.coverUrl === PLACEHOLDER_IMAGE ? siteConfig.defaultOgImage : product.coverUrl}` (spec 5.4) | Spec #29 |
| D23 | Link trong footer | `tel:` cho hotline. Zalo là link thường, không `target="_blank"` | Spec không nêu, giữ đơn giản |
| D24 | H1 trang chủ khi hero render | Hero render thì H1 nằm trong `.hero`, nội dung là `hero.title` nếu có, nếu không là `siteConfig.name`. Hero không render thì H1 là `siteConfig.name` đầu `#san-pham`. Luôn đúng một H1 | Spec 6.1 mục 3 và #56 |
| D25 | Spec #48 ẩn `.filter-bar` và `#khong-gian` khi catalog lỗi, nhưng ô tìm kiếm ở header vẫn hiện và không làm gì | **Mở rộng so với spec:** khi catalog lỗi, script ẩn thêm `.header-search`. Đây là điều khiển chết, cùng nguyên tắc #65. Chủ sản phẩm cần xác nhận (xem mục 5, R8) | Tránh điều khiển chết |
| D26 | Spec 4.2 mục 3 ghi `*`, `body`, `[id] { scroll-margin-top }` | Chỉ áp `[id] { scroll-margin-top: var(--header-h); }`. `body` và `*` không phải đích neo | Đích neo luôn là phần tử có `id` |

---

## 4. Các pha triển khai (theo spec 8.5)

**Quy tắc chung cho mọi pha:**
- Mỗi pha là một commit riêng, message tiếng Anh theo Conventional Commits. Message kết thúc bằng dòng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Trước commit: cổng chung của pha (mục 2.3) phải pass, và pha đó phải không có file ngoài danh sách của nó.
- Format chỉ file đã sửa: `npx prettier --write <đường dẫn file>` chạy từ root, sau đó `npm run format:check`. Không chạy `npm run format` cho cả repo.
- Không chạy `npm run build` lẻ để xác nhận cổng. Build đầy đủ chỉ chạy qua `scripts/integration.sh` (pha 4 trở đi).

### Pha 1: Nền CSS

**File duy nhất:** `storefront/src/styles/global.css`.

Nguyên tắc pha này: chỉ đổi giá trị token, cỡ chữ, bo góc và `[hidden]`. Không đổi layout (layout chip, lưới, thanh CTA thuộc pha 5 và 6).

**Bước 1.1.** Thay toàn bộ dòng 1–10 (khối `:root` hiện tại) bằng đúng khối sau. `--brand` và `--brand-dark` bị bỏ, nên mọi `var(--brand)` còn lại phải được thay ở bước 1.3:

```css
[hidden] {
  display: none !important;
}

:root {
  --bg: #FAF9F6;
  --surface: #FFFFFF;
  --secondary: #E9E3D8;
  --border: #E5E1D9;
  --primary: #292820;
  --on-primary: #FFFFFF;
  --text: #333333;
  --accent: #A47B52;
  --accent-text: #7A5634;
  --muted: #858178;
  --muted-text: #635F57;
  --hero-overlay: rgba(41, 40, 32, 0.70);
  --radius: 8px;
  --header-h: 0px;
  --cta-h: 0px;
  --font-serif: Georgia, 'Times New Roman', 'Noto Serif', serif;
  --font-sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 24px;
  --space-6: 32px;
}
```

Giá trị lấy từ spec 4.1 và 4.4. `--hero-overlay` là `rgba(41,40,32,0.70)` theo spec 6.1 mục 3 (quyết định #20).

**Bước 1.2.** Thêm ngay sau `:root` các quy tắc nền (spec 4.2 mục 3 đến 5, bỏ `*` và `body` theo D26):

```css
[id] {
  scroll-margin-top: var(--header-h);
}

@media (prefers-reduced-motion: no-preference) {
  html {
    scroll-behavior: smooth;
  }
}

:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}

.hero :focus-visible {
  outline-color: var(--on-primary);
}
```

**Bước 1.3.** Thay màu và cỡ chữ theo bảng ở đây. Mọi dòng là selector hiện có trong `global.css` (số dòng là dòng gốc trên nhánh). Chỉ đổi thuộc tính được liệt kê, không đổi thuộc tính khác:

| Selector (dòng gốc) | Thay đổi |
|---|---|
| `body` (16–22) | `font-family: var(--font-sans)`. `background: var(--bg)`, `color: var(--text)`, giữ `line-height: 1.5` |
| `.site-header` (29–36) | `background: var(--surface)`, `color: var(--primary)`, thêm `border-bottom: 1px solid var(--border)`, `box-shadow: 0 2px 6px rgba(41, 40, 32, 0.08)` |
| `.header-inner` (38–46) | `padding: 12px max(16px, env(safe-area-inset-right)) 12px max(16px, env(safe-area-inset-left))` (spec 4.4, #70) |
| `.brand-link` (48–55) | `font-family: var(--font-serif)`, `font-size: 18px`, `font-weight: 700` (giữ) |
| `.header-search input` (76–83) | `border: 1px solid var(--muted)`, `background: var(--surface)`, `color: var(--text)`, `border-radius: var(--radius)`, `min-height: 36px` |
| `.page-wrap` (85–89) | `padding: 16px max(16px, env(safe-area-inset-right)) 16px max(16px, env(safe-area-inset-left))` (spec #50) |
| `.filter-bar` (91–102) | `background: var(--surface)`, `border-radius: var(--radius)`, `border: 1px solid var(--border)` (giữ) |
| `.chip` (110–119) | `background: var(--surface)`, `border: 1px solid var(--muted)`, `color: var(--text)`, `border-radius: var(--radius)`, `font-size: 14px`. Xóa `999px` |
| `.chip.active` (121–125) | `background: var(--primary)`, `border-color: var(--primary)`, `color: var(--on-primary)`. Giữ class `.active` đến pha 5 (D3) |
| `.sort-select` (127–134) | `border: 1px solid var(--muted)`, `border-radius: var(--radius)`, `font-size: 14px`, `background: var(--surface)` |
| `.card-media` (172–177) | `background: var(--secondary)` |
| `.badge-discount` (186–196) | `background: var(--primary)`, `color: var(--on-primary)`. Giữ `border-radius: 4px` (D12) |
| `.badge-oos` (198–208) | `background: rgba(41, 40, 32, 0.88)`, `color: var(--on-primary)`, `font-size: 12px` (từ 11px) |
| `.card-title` (218–227) | `font-size: 14px`, `font-weight: 600` (từ 500) |
| `.card-price` (229–234) | `color: var(--primary)`, `font-size: 16px` (từ 15px), `font-weight: 600`, `font-variant-numeric: tabular-nums` |
| `.empty-state` (236–243) | `color: var(--muted-text)` |
| `.breadcrumb` (245–249) | `font-size: 14px`, `color: var(--muted-text)` |
| `.breadcrumb a:hover` (251–253) | `color: var(--accent-text)` |
| `.main-image` (271–278) | `background: var(--secondary)`, `border-radius: var(--radius)` |
| `.thumb-btn` (287–295) | `border-radius: var(--radius)` (D12) |
| `.thumb-btn.active` (297–299) | `border-color: var(--primary)` |
| `.detail-title` (308–312) | `font-family: var(--font-serif)`, giữ `font-size: 22px` |
| `.price-box` (314–323) | `background: var(--bg)`, `border-radius: var(--radius)` |
| `.price-current` (325–329) | `color: var(--primary)`, `font-size: 24px` (từ 26px), `font-weight: 600` |
| `.price-original` (331–335) | `color: var(--muted-text)`, `font-size: 14px` (từ 15px) |
| `.price-badge` (337–344) | `background: var(--primary)`, `color: var(--on-primary)`, giữ `border-radius: 4px` |
| `.variant-label` (350–355) | `color: var(--muted-text)`, `font-size: 14px` |
| `.variant-btn` (363–372) | `background: var(--surface)`, `border: 1px solid var(--muted)`, `color: var(--primary)`, `border-radius: var(--radius)`, `font-size: 14px` |
| `.variant-btn.active` (374–379) | `border-color: var(--primary)`, `color: var(--primary)`, `background: var(--secondary)`, `font-weight: 600` |
| `.variant-btn.oos` (381–383) | **Xóa** `opacity: 0.55`. Thêm `color: var(--muted-text)` (spec 6.2, #22) |
| `.share-btn` (385–397) | `border: 1px solid var(--primary)`, `color: var(--primary)`, `background: var(--surface)`, `border-radius: var(--radius)` |
| `.share-btn:hover` (399–401) | `background: var(--secondary)` |
| `.section-card h2` (411–414) | `font-family: var(--font-serif)`, `font-size: 22px`, `display: inline-block`, `padding-bottom: 6px`, `border-bottom: 2px solid var(--accent)` (spec 4.3 mục 1, D14) |
| `.specs-table th` (429–434) | `color: var(--muted-text)`, `background: var(--bg)` |
| `.description-text` (436–440) | `font-size: 16px`, `line-height: 1.65` |
| `.toast` (442–453) | `background: var(--primary)`, `color: var(--on-primary)`, `border-radius: var(--radius)`, `font-size: 14px`, `opacity: 0`, `pointer-events: none`. Giữ `position: fixed; bottom: 20px` (pha 4 đổi theo `--cta-h`) |
| `.site-footer` (455–460) | `color: var(--muted-text)`, `font-size: 14px`, `padding: 28px max(16px, env(safe-area-inset-right)) 28px max(16px, env(safe-area-inset-left))` |
| `.product-card:hover` (167–170) | `box-shadow: 0 8px 18px rgba(41, 40, 32, 0.08)` |

**Bước 1.4.** Thêm ngay sau `.toast` (không thay thế):

```css
.toast--visible {
  opacity: 1;
  pointer-events: auto;
}
```

**Bước 1.5.** Kiểm chứng (bắt buộc trước khi chạy cổng):

```bash
cd D:/static-shop-cms
# 1. Không còn --brand và không còn opacity 0.55 trong toàn storefront.
grep -rn "var(--brand" storefront/src && echo "FAIL" || echo "OK brand"
grep -rn "opacity: 0.55" storefront/src && echo "FAIL" || echo "OK opacity"
# 2. Hex và rgba ngoài :root trong global.css chỉ còn các giá trị spec cho phép.
grep -nE "#[0-9a-fA-F]{3,6}|rgba?\(" storefront/src/styles/global.css
```

Kết quả các lệnh `grep` ở bước 1.5 chỉ được có: hex trong khối `:root` (dòng 1–30), `rgba(41, 40, 32, 0.08)` (shadow), `rgba(41, 40, 32, 0.88)` (badge hết hàng). Không được có hex lẻ nào khác (spec 4.3, #38). Nếu có, dừng và sửa trước khi chạy cổng.

**Tiêu chí chấp nhận pha 1:**
- Cổng chung pass.
- Ba lệnh grep ở bước 1.5 cho kết quả đúng.
- Không còn `--muted` dùng làm màu chữ. Kiểm: `grep -n "color: var(--muted)" storefront/src/styles/global.css` không có kết quả.

**Cổng pha 1:** `npm run lint`, `npm run format:check` (root), `npm run check`, `npm test` (storefront).

### Pha 2: `site.config.ts`

**File:** `storefront/src/site.config.ts` (thay toàn bộ nội dung).

**Bước 2.1.** Thay toàn bộ file bằng khối code ở spec mục 5.1 (từ `export interface LivingSpaceConfig` đến hết `siteConfig`, spec dòng 199–277). Copy nguyên văn, không sửa giá trị. Giá trị đã đúng với thông tin kinh doanh (spec mục 1): `name: 'Xưởng Gỗ Sơn Hải'`, `hotlineDisplay: '0386 407 120'`, `hotlineTel: '+84386407120'`, `zaloUrl: 'https://zalo.me/0386407120'`. Các trường marketing để trống (`tagline`, `hero.title`, `hero.subtitle`, `hero.eyebrow`, `hero.ctaLabel`, `brandStory.body`, `announcement`, `address`, `hours`). `hero.image` để `''` (P0).

**Bước 2.2.** Kiểm chứng:

```bash
cd D:/static-shop-cms
grep -n "as const" storefront/src/site.config.ts && echo "FAIL" || echo "OK no as const"
grep -n "export interface SiteConfig" storefront/src/site.config.ts
grep -n "defaultOgImage: '/placeholder-product.svg'" storefront/src/site.config.ts
```

**Tiêu chí chấp nhận pha 2:**
- Không còn `as const`. Có `interface SiteConfig` với `contact.hotlineTel: string`.
- Không có lỗi TS2367 khi `npm run check`.
- `defaultOgImage` vẫn là SVG (spec 5.4, #47).

**Cổng pha 2:** cổng chung (`npm run lint`, `npm run format:check`, `npm run check`, `npm test`).

Ghi chú: `BaseLayout.astro` đọc `siteConfig.description`, `name`, `favicon`, `logo`, `locale`, `defaultOgImage`. Các trường này còn nguyên tên nên không cần sửa ở pha 2.

### Pha 3: `lib/filter.ts` và `filter.test.ts` (TDD bắt buộc, spec #41)

**File mới:** `storefront/src/lib/filter.ts`, `storefront/src/lib/filter.test.ts`.

**Quy trình TDD (bắt buộc theo thứ tự):**

**Bước 3.1 (đỏ, test trước).** Tạo `storefront/src/lib/filter.test.ts` với toàn bộ ca ở bảng dưới. File import từ `'./filter'`. Chưa tạo `filter.ts`. Chạy:

```bash
cd D:/static-shop-cms/storefront && npx vitest run src/lib/filter.test.ts
```

Kỳ vọng: test thất bại vì không tải được module (`Cannot find module './filter'` hoặc `Failed to load`). Ghi lại kết quả.

**Bước 3.2 (đỏ có nghĩa).** Tạo `storefront/src/lib/filter.ts` chỉ gồm type và chữ ký, mỗi hàm `throw new Error('not implemented')`. Đây là điểm xuất phát có type rõ. Chạy lại `npx vitest run src/lib/filter.test.ts`. Kỳ vọng: mọi ca đều đỏ với thông báo `not implemented`. Không ca nào được xanh. Nếu có ca xanh, ca đó không kiểm được gì và phải sửa.

**Bước 3.3 (xanh).** Thay thân hàm bằng triển khai ở bước 3.4. Chạy lại test cho đến khi mọi ca xanh.

**Bước 3.4 (nội dung `filter.ts`).** Export đúng chữ ký của spec 6.1 mục 5, cộng `ActiveFilter` (spec 6.4 nêu nhưng mục 6.1 không export):

```ts
export type ActiveFilter =
  | { mode: 'all' }
  | { mode: 'category'; categoryId: string }
  | { mode: 'space'; spaceId: string; categoryIds: string[] };

export interface FilterItem {
  id: string;
  name: string;
  category_id: string | null;
  displayMinPrice: number;
  sort_order: number;
  updated_at: string;
  effectiveOutOfStock?: boolean;
}
export type PriceBucket = 'all' | 'lt3' | '3to10' | '10to20' | 'gte20';
export type SortKey = 'default' | 'price_asc' | 'price_desc';
export interface FilterState {
  query: string;
  filter: ActiveFilter;
  price: PriceBucket;
  sort: SortKey;
}
export function normalizeVi(text: string): string;
export function priceInBucket(price: number, bucket: PriceBucket): boolean;
export function filterAndSort<T extends FilterItem>(items: T[], state: FilterState): T[];
```

Triển khai:
- `normalizeVi(text)`: `text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()`. Cùng logic với `index.astro:49-55`. Thứ tự `replace` trước `toLowerCase` là bắt buộc để `Đ` hoa thành `d`.
- `priceInBucket(price, bucket)`: khoảng nửa mở `[min, max)` (spec 6.1 mục 5). `lt3` là `[0, 3000000)`, `3to10` là `[3000000, 10000000)`, `10to20` là `[10000000, 20000000)`, `gte20` là `[20000000, ∞)`, `all` luôn `true`.
- `filterAndSort(items, state)`:
  1. Giá: nếu `state.price !== 'all'` thì giữ item có `priceInBucket(displayMinPrice, state.price)`.
  2. Chế độ: `all` giữ mọi item (kể cả `category_id === null`). `category` giữ `category_id === categoryId`. `space` giữ `category_id` nằm trong `categoryIds`. `null` bị loại ở hai chế độ sau.
  3. Tìm kiếm: `q = normalizeVi(state.query.trim())`. Nếu `q === ''` thì không lọc. Nếu không, giữ `normalizeVi(name).includes(q)`.
  4. Sắp xếp: `price_asc` và `price_desc` so `displayMinPrice`. Khi bằng giá, hoặc khi `sort === 'default'`, so `sort_order` tăng dần rồi `updated_at` giảm dần (khớp `index.astro:92-93`).
  5. Không lọc và không đẩy `effectiveOutOfStock` xuống cuối (N2, #79).
  6. Trả mảng mới, không sửa `items` đầu vào.

**Bảng ca kiểm thử (`filter.test.ts`, bắt buộc theo spec mục 9):**

| Nhóm | Ca | Kỳ vọng |
|---|---|---|
| normalizeVi | `normalizeVi('Bàn ăn')` | `'ban an'` |
| normalizeVi | `normalizeVi('ban an')` khớp `'Bàn ăn'` | `normalizeVi('Bàn ăn').includes(normalizeVi('ban an'))` là `true` |
| normalizeVi | `normalizeVi('Đèn bàn')` | `'den ban'` |
| normalizeVi | idempotent | `normalizeVi(normalizeVi(x)) === normalizeVi(x)` với `x = 'Đèn Bàn'` |
| priceInBucket | 10.000.000 ở `10to20` | `true` |
| priceInBucket | 10.000.000 ở `3to10` | `false` |
| priceInBucket | 3.000.000 ở `lt3` | `false` |
| priceInBucket | 3.000.000 ở `3to10` | `true` |
| priceInBucket | 20.000.000 ở `10to20` | `false` |
| priceInBucket | 20.000.000 ở `gte20` | `true` |
| priceInBucket | 19.999.999 ở `gte20` | `false` |
| priceInBucket | `all` với `0` và `1e12` | `true` |
| filterAndSort | query `zzzzz` | `[]` |
| filterAndSort | query `''` và `'   '` | trả toàn bộ, đúng số lượng |
| filterAndSort | query `'  ban an  '` và `'ban an'` | cùng kết quả (trim, #62) |
| filterAndSort | `price_asc`, hai item cùng giá, `sort_order` khác nhau | thứ tự theo `sort_order` |
| filterAndSort | `price_asc`, hai item cùng giá, cùng `sort_order`, `updated_at` khác | `updated_at` mới hơn đứng trước |
| filterAndSort | `price_desc` với cùng giá | cùng quy tắc tie-break |
| filterAndSort | `sort: 'default'` | `sort_order` tăng, rồi `updated_at` giảm |
| filterAndSort | `category_id === null`, mode `all` | có trong kết quả |
| filterAndSort | `category_id === null`, mode `category` | không có |
| filterAndSort | `category_id === null`, mode `space` | không có |
| filterAndSort | mode `space`, `categoryIds: ['cat-a','cat-b']` | chỉ item thuộc `cat-a` hoặc `cat-b` |
| filterAndSort | mode `category`, `categoryId: 'cat-a'` | chỉ item `cat-a` |
| filterAndSort | AND: mode `category` `cat-a` + price `3to10` + query `'ban'` | chỉ item thỏa cả ba |
| filterAndSort | out-of-stock: item có `effectiveOutOfStock: true`, sort `default` | không bị đẩy xuống cuối; thứ tự theo `sort_order` |
| filterAndSort | price `all`, query rỗng, mode `all` | trả đủ, không đổi thứ tự đầu vào khi cùng `sort_order` |

**Tiêu chí chấp nhận pha 3:**
- `npx vitest run src/lib/filter.test.ts` xanh toàn bộ.
- Bảng ca ở trên có đủ dòng. Số ca `it(` trong `filter.test.ts` không ít hơn số dòng trong bảng.
- Đã ghi lại kết quả đỏ ở bước 3.1 và 3.2.

**Cổng pha 3:** cổng chung, và `npm test` (storefront) phải có `filter.test.ts` trong danh sách file.

---

### Pha 4: `BaseLayout`, `ProductCard`, `ShareButton`

**File:**
- `storefront/src/layouts/BaseLayout.astro`
- `storefront/src/components/ProductCard.astro`
- `storefront/src/components/ShareButton.astro`
- `storefront/src/styles/global.css` (chỉ các rule dưới đây, D9)

**Bước 4.1 (BaseLayout, meta).** Dòng 41: `<meta name="viewport" content="width=device-width, initial-scale=1.0" />` đổi thành `content="width=device-width, initial-scale=1.0, viewport-fit=cover"` (spec 6.0).

**Bước 4.2 (BaseLayout, cờ `js`).** Thêm ngay sau dòng 42 (`<title>`), trong `<head>`, đúng dạng sau (spec #74):

```astro
    <script is:inline>document.documentElement.classList.add('js');</script>
```

Không thêm `type="module"`, không thêm `src`. Đây là thẻ đầu tiên trong `<head>` có nội dung, để class `js` có trước khi render.

**Bước 4.3 (BaseLayout, props).** Mở rộng `interface Props` (dòng 6–13) và phần destructure (dòng 15–22):
- `pageClass?: string` (mặc định `undefined`).
- `navLinks?: { href: string; label: string }[]` (mặc định `[]`, D1).

Gắn `<body class={pageClass}>` thay cho `<body>` ở dòng 57.

**Bước 4.4 (BaseLayout, announcement và header nav).**
- Ngay trước `<header class="site-header">` (dòng 58) thêm:

```astro
    {siteConfig.announcement && <div class="announcement-bar">{siteConfig.announcement}</div>}
```

- Trong `.header-inner`, sau `</a>` của brand (dòng 63), thêm:

```astro
        {navLinks.length > 0 && (
          <nav class="header-nav" aria-label="Điều hướng trang">
            {navLinks.map((link) => <a href={link.href}>{link.label}</a>)}
          </nav>
        )}
```

**Bước 4.5 (BaseLayout, footer, dòng 76–78).** Thay toàn bộ `<footer>` bằng:

```astro
    <footer class="site-footer">
      <p class="footer-name">© {new Date().getFullYear()} {siteConfig.name}</p>
      {siteConfig.contact.hotlineTel && (
        <p><a href={`tel:${siteConfig.contact.hotlineTel}`}>{siteConfig.contact.hotlineDisplay}</a></p>
      )}
      {siteConfig.contact.zaloUrl && (
        <p><a href={siteConfig.contact.zaloUrl}>Zalo</a></p>
      )}
      {siteConfig.contact.address && <p>{siteConfig.contact.address}</p>}
      {siteConfig.contact.hours && <p>{siteConfig.contact.hours}</p>}
    </footer>
```

Điều kiện hiển thị theo spec 5.2 (từng dòng có giá trị mới render). Không có dòng trống.

**Bước 4.6 (BaseLayout, script `--header-h`).** Thêm `<script>` ở cuối file (không `is:inline`, vì không cần chạy sớm):

```ts
const header = document.querySelector<HTMLElement>('.site-header');
if (header) {
  const apply = () => document.documentElement.style.setProperty('--header-h', `${header.offsetHeight}px`);
  new ResizeObserver(apply).observe(header);
  apply();
}
```

Spec 4.2 và #40. Trên trang chi tiết, `body.page-product { --header-h: 0px }` (pha 6) ghi đè giá trị kế thừa, nên không cần đổi JS.

**Bước 4.7 (ProductCard, onerror).** Dòng 13. Thêm `onerror` ở cuối thẻ `<img>`, sau `decoding="async"`, để thứ tự thuộc tính còn khớp `ci-assert.mjs:78` (`width`, `height`, `loading`, `decoding`):

```astro
    <img src={product.coverUrl} alt={product.name} width="400" height="400" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/placeholder-product.svg'" />
```

Spec 6.1 (thẻ sản phẩm), #30, `ProductCard.astro:13` hiện không có `onerror` (spec mục 2 dòng 17).

**Bước 4.8 (ShareButton, toast, dòng 13).** Thay `<div class="toast" data-share-toast hidden>` bằng:

```astro
  <div class="toast" data-share-toast role="status" aria-live="polite"></div>
```

Bỏ `hidden` (spec #45, #57). Nội dung ban đầu rỗng, nên trang không đọc gì khi tải.

**Bước 4.9 (ShareButton, script, dòng 40–48).** Thay `showToast` bằng:

```ts
    function showToast(message: string) {
      if (!toast) return;
      toast.textContent = message;
      toast.classList.add('toast--visible');
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        toast.classList.remove('toast--visible');
      }, 2500);
    }
```

Giữ nguyên `copyLink` (dòng 19–33) và luồng `navigator.share` → clipboard → `execCommand` (dòng 50–67). Hint `execCommand` deprecated tại dòng 30 là có sẵn, không gỡ trong plan này.

**Bước 4.10 (global.css, các rule của pha 4).** Thêm (không thay thế rule khác):

```css
.announcement-bar {
  background: var(--secondary);
  color: var(--text);
  text-align: center;
  font-size: 14px;
  padding: 8px max(16px, env(safe-area-inset-right)) 8px max(16px, env(safe-area-inset-left));
}

.header-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 14px;
}

.header-nav a {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
}

.header-nav a:hover {
  color: var(--accent-text);
}

.footer-name {
  margin: 0 0 8px;
}

.site-footer p {
  margin: 4px 0;
}

.site-footer a {
  text-decoration: underline;
}

@media (max-width: 767px) {
  .toast {
    bottom: calc(var(--cta-h) + 16px);
  }
}
```

Ghi chú: `.toast` ở dưới 768px đã có `bottom` từ pha 1 (20px). Rule media ở đây ghi đè, và `--cta-h` là 0px đến khi pha 6 xong (nên bottom tạm là 16px, chấp nhận được).

**Bước 4.11 (global.css, product page).** Các rule của spec 6.0, dùng `pageClass` từ 4.3, đặt ở đây để pha 4 đủ dùng:

```css
body.page-product .site-header {
  position: static;
}

body.page-product {
  --header-h: 0px;
}
```

**Bước 4.12 (kiểm chứng).**

```bash
cd D:/static-shop-cms
grep -n "viewport-fit=cover" storefront/src/layouts/BaseLayout.astro
grep -n "classList.add('js')" storefront/src/layouts/BaseLayout.astro
grep -n "onerror" storefront/src/components/ProductCard.astro
grep -n "role=\"status\"" storefront/src/components/ShareButton.astro
grep -n "data-share-toast hidden" storefront/src/components/ShareButton.astro && echo "FAIL" || echo "OK no hidden toast"
```

Sau khi chạy `integration.sh` ở cổng pha 4 (mục 2.5), kiểm `storefront/dist/index.html`:
- Thẻ `<script>` chứa `classList.add('js')` nằm trong `<head>`, không có `type="module"` hay `src` (spec #74, checklist mục 9). Lệnh: `sed -n '/<head>/,/<\/head>/p' storefront/dist/index.html | grep -n "classList.add('js')"`.

**Tiêu chí chấp nhận pha 4:**
- Các lệnh grep ở 4.12 cho kết quả đúng.
- Toast không còn `hidden` và có `role="status"` trong HTML tĩnh.
- Footer không có dòng trống khi cấu hình liên hệ bị bỏ trống (kiểm ở mục 6, #9).

**Cổng pha 4:**
- Cổng chung (`npm run lint`, `npm run format:check`, `npm run check`, `npm test`).
- `bash scripts/integration.sh` exit 0, gồm `ci-assert.mjs empty` và `ci-assert.mjs seeded`. Đây là cổng bắt buộc theo spec #78. Kết quả chưa biết trên Windows, xem R11.
- Khuyến nghị: chạy hai test shell và node trong CI job `integration` (`bash scripts/tests/integration-files.test.sh`, `node --test scripts/tests/release-utils.test.mjs`) để khớp CI. Hai lệnh này không đổi với pha này nhưng CI chạy chúng.


### Pha 5: `index.astro` (trang chủ, lọc)

**File:**
- `storefront/src/pages/index.astro` (thay toàn bộ)
- `storefront/src/styles/global.css` (rule bộ lọc, lưới, hero, nút)

Nguồn đối chiếu: `index.astro` hiện có 134 dòng. Dòng 10–27 là thanh lọc hiện tại (chip và select 3 option `newest`, `price_asc`, `price_desc`). Dòng 39–133 là script. Script được thay bằng lời gọi `lib/filter.ts` (spec 6.1 mục 5, #41).

**Bước 5.1 (CSS, chip và bộ lọc).** Thêm hoặc thay các rule sau. Selector cũ được giữ tên:
- `.chips` (dòng gốc 104–108): `flex-wrap: nowrap; overflow-x: auto; padding: 4px;` (spec #25, mục 6.1 mục 5). Bỏ `flex-wrap: wrap`.
- `.chip`: thêm `flex: 0 0 auto; white-space: nowrap;` (D3 đã đổi màu ở pha 1).
- `.chip[aria-pressed='true']`: `background: var(--primary); border-color: var(--primary); color: var(--on-primary);`. Giữ `.chip.active` từ pha 1 cho đến khi xóa ở bước 5.5.
- `.filter-bar`: `align-items: center`. Với `.filter-details` và `.sort-select` xem dưới.
- `.filter-details > summary`: `min-height: 44px; display: flex; align-items: center; cursor: pointer; font-size: 14px;`.
- `.sort-select` (dùng cho cả `#price-select` và `#sort-select`, D20): thêm `min-height: 44px;` trên mobile (spec #71).
- `.filter-label`: `font-size: 14px; color: var(--muted-text); display: flex; gap: 8px; align-items: center;`.
- `.filter-label button`: `min-height: 44px; min-width: 44px; background: none; border: 1px solid var(--muted); border-radius: var(--radius); cursor: pointer;` (ô xóa nhãn lọc).
- Media query `@media (min-width: 768px)`:
  - `.filter-details { display: contents; }`
  - `.filter-details > summary { display: none; }`
  - `.sort-select { min-height: 0; }` (chỉ bỏ ràng buộc ở desktop nếu cần, không bắt buộc).
- Lưới (dòng gốc 136–153): base giữ `repeat(2, minmax(0, 1fr))`, `gap: 10px`. `@media (min-width: 768px)` đổi `repeat(3, ...)`, `gap: 14px`. `@media (min-width: 1024px)` đổi `repeat(4, ...)`. Spec #26 (3 cột từ 768px, 4 cột từ 1024px).

**Bước 5.2 (CSS, hero và nút).** Thêm vào `global.css` (spec 6.1 mục 3, 6.3, #58, #60):

```css
.hero {
  position: relative;
  aspect-ratio: 4 / 3;
  margin-bottom: var(--space-5);
  border-radius: var(--radius);
  overflow: hidden;
  background: var(--secondary);
  display: flex;
  align-items: flex-end;
}

@media (min-width: 768px) {
  .hero { aspect-ratio: 16 / 9; }
}

.hero-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.hero-overlay {
  position: absolute;
  inset: 0;
  background: var(--hero-overlay);
}

.hero--plain {
  color: var(--primary);
}

.hero-content {
  position: relative;
  padding: var(--space-4) max(16px, env(safe-area-inset-right)) var(--space-4) max(16px, env(safe-area-inset-left));
  color: var(--on-primary);
  max-width: 720px;
}

.hero--plain .hero-content {
  color: var(--primary);
}

.hero-eyebrow {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  margin: 0 0 var(--space-2);
}

.hero-eyebrow::before {
  content: '';
  width: 24px;
  height: 2px;
  background: var(--accent);
}

.hero-title {
  font-family: var(--font-serif);
  font-size: 28px;
  line-height: 1.25;
  margin: 0 0 var(--space-2);
}

@media (min-width: 768px) {
  .hero-title { font-size: 40px; }
}

.hero-subtitle {
  margin: 0 0 var(--space-4);
  line-height: 1.5;
}

.btn-primary,
.btn-primary--inverse,
.btn-outline {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 10px 16px;
  border-radius: var(--radius);
  font-weight: 600;
  text-decoration: none;
  font: inherit;
  cursor: pointer;
}

.btn-primary {
  background: var(--primary);
  color: var(--on-primary);
  border: 1px solid var(--primary);
}

.btn-primary--inverse {
  background: var(--surface);
  color: var(--primary);
  border: 1px solid var(--surface);
}

.btn-outline {
  background: var(--surface);
  color: var(--primary);
  border: 1px solid var(--primary);
}
```

Ghi chú: `.hero-content` và `.hero--plain` theo spec 5.2 (nền `--secondary`, chữ `--primary`, không overlay khi không có ảnh). `font: inherit` đặt sau `font-weight` để không bị ghi đè, và `font-size` lấy từ nội dung.

**Bước 5.3 (CSS, chỗ khác).** Thêm `.space-card` (thẻ Không gian sống, D21 là `<button>`):

```css
.space-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
  margin-bottom: var(--space-5);
}

@media (min-width: 768px) {
  .space-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

.space-card {
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: var(--space-4);
  font: inherit;
  color: var(--text);
  cursor: pointer;
  min-height: 44px;
}

.space-card h3 {
  font-family: var(--font-serif);
  font-size: 18px;
  margin: 0 0 var(--space-1);
}

.space-card p {
  margin: 0;
  font-size: 14px;
  color: var(--muted-text);
}

```

**Bước 5.4 (index.astro, frontmatter).** Thay toàn bộ phần frontmatter (dòng 1–7):

- Import `siteConfig` từ `'../site.config'`, và `getCatalog` như cũ.
- Tính `spaces` lúc build theo spec 5.3:
  1. Tạo map `slugToId` từ `catalog.categories` (`slug` → `id`).
  2. Đếm sản phẩm theo `category_id`: `countById`.
  3. Với mỗi `space` trong `siteConfig.livingSpaces`: `categoryIds = space.categorySlugs.map(slug => slugToId.get(slug))`. Nếu slug không có trong map, `console.warn('[livingSpaces] slug không tồn tại: ' + slug)` và bỏ slug. Giữ `categoryIds` có `countById.get(id) > 0`. Nếu rỗng, bỏ cả thẻ.
  4. Kết quả là mảng `{ id, title, subtitle, categoryIds }`.
- `visibleCategories = catalog.categories.filter(c => countById.get(c.id) > 0)` (spec #49).
- `hasProducts = catalog.products.length > 0`.
- `heroTitle = siteConfig.hero.title`, `heroImage = siteConfig.hero.image`, `hasHero = Boolean(heroTitle || heroImage)`.
- `h1Text = heroTitle || siteConfig.name` (chỉ dùng khi hero render; D24).
- `navLinks` theo D1 và spec 6.1 mục 2: luôn có `{ href: '#san-pham', label: 'Sản phẩm' }`; thêm `{ href: '#khong-gian', label: 'Không gian sống' }` khi `spaces.length > 0` (đặt trước); thêm `{ href: '#cau-chuyen', label: 'Câu chuyện' }` khi `siteConfig.brandStory.body !== ''`. Thứ tự: Không gian sống, Sản phẩm, Câu chuyện.

**Bước 5.5 (index.astro, markup).** Thay toàn bộ phần body (dòng 9–37) bằng cấu trúc sau, theo thứ tự:

1. `<BaseLayout showSearch={true} canonicalPath="/" navLinks={navLinks}>`.
2. Nếu `hasHero`: `<section class={`hero ${heroImage ? '' : 'hero--plain'}`} aria-labelledby="hero-title">` gồm:
   - `<img class="hero-img" src={heroImage} alt={siteConfig.hero.imageAlt} width="1280" height="720" fetchpriority="high" decoding="async" />` khi `heroImage` có giá trị. **Không** có `loading`.
   - `<div class="hero-overlay" aria-hidden="true"></div>` khi `heroImage` có giá trị.
   - `<div class="hero-content">`, trong có: `eyebrow` (nếu có), `<h1 id="hero-title" class="hero-title">{h1Text}</h1>`, `subtitle` (nếu có), nút `<a class="btn-primary btn-primary--inverse" href="#san-pham">{ctaLabel}</a>` khi `ctaLabel` có giá trị.
   - Lưu ý: `hero.imageAlt` là chuỗi có sẵn trong config, không sửa.
3. Nếu `!hasHero`: `<h1 class="sr-only">{siteConfig.name}</h1>` đặt đầu `#san-pham` (D24). Chỉ thêm `.sr-only` nếu cần giữ đúng một H1. Thêm rule `.sr-only` vào CSS (`position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap;`). Lý do: không hiện tiêu đề thừa khi chưa có hero, nhưng vẫn có đúng một H1 (#56).
4. Nếu `spaces.length > 0`: `<section id="khong-gian" class="section-card" aria-labelledby="khong-gian-title">` với `<h2 id="khong-gian-title">Không gian sống</h2>` và `<div class="space-grid">`. Mỗi thẻ: `<button type="button" class="space-card" data-space-id={s.id} data-space-title={s.title} data-category-ids={s.categoryIds.join(' ')}><h3>{s.title}</h3><p>{s.subtitle}</p></button>`.
5. `<section id="san-pham" aria-label="Sản phẩm">`:
   - Nếu `hasProducts`: `<div class="filter-bar" id="filter-bar">` gồm:
     - `<div class="chips" id="category-chips" role="group" aria-label="Danh mục">`. Chip đầu: `<button type="button" class="chip active" data-category="" aria-pressed="true">Tất cả</button>` (giữ `.active` đến khi xóa ở bước 5.7). Mỗi `visibleCategories`: `<button type="button" class="chip" data-category={c.id} data-category-name={c.name} aria-pressed="false">{c.name}</button>`.
     - `<details class="filter-details" id="filter-details">` với `<summary>Lọc và sắp xếp <span id="filter-count"></span></summary>`, gồm `<select id="price-select" class="sort-select" aria-label="Lọc theo giá">` với các `<option>`: `value="all"` Tất cả, `lt3` Dưới 3 triệu, `3to10` 3–10 triệu, `10to20` 10–20 triệu, `gte20` Từ 20 triệu. Và `<select id="sort-select" class="sort-select" aria-label="Sắp xếp sản phẩm">` với `value="default"` Mặc định, `price_asc` Giá thấp → cao, `price_desc` Giá cao → thấp.
     - `<div class="filter-label" id="filter-label" hidden>` gồm `<span id="filter-label-text"></span>` và `<button type="button" id="filter-label-clear" aria-label="Xóa nhãn lọc">×</button>`. Ký tự `×` là nội dung nút, không phải icon lib (không thêm dependency).
   - `<div class="product-grid" id="product-grid">` với `products.map(...)` `<ProductCard product={product} />` (giữ như cũ). Nếu `!hasProducts`, thêm `hidden` vào thẻ.
   - `<div class="empty-state" id="empty-state" hidden>` nội dung "Không tìm thấy sản phẩm phù hợp." và `<button type="button" class="btn-outline" id="reset-filters">Xóa bộ lọc</button>`. Mặc định `hidden`, script bật (D10, #68).
   - `<div class="empty-state" id="empty-catalog" hidden={hasProducts}>` nội dung "Chưa có sản phẩm để hiển thị." **Không** có nút (#68, D10). Lưu ý: dùng `hidden` đúng với cờ `hasProducts`.
   - Ghi chú: thuộc tính `hidden={hasProducts}` và `hidden` mặc định phải khớp cờ. Kiểm bằng `dist` ở bước 5.9.
6. Nếu `siteConfig.brandStory.body`: `<section id="cau-chuyen" class="section-card">` với `<h2>{siteConfig.brandStory.title}</h2><p class="description-text">{siteConfig.brandStory.body}</p>`.
7. Nếu `siteConfig.commitments.length > 0`: `<section class="section-card">` `<h2>Cam kết dịch vụ</h2>` và `<ul>` với mỗi phần tử `<li><strong>{title}</strong> {description}</li>`.
8. Đóng `</section>` của `#san-pham`.

**Bước 5.6 (index.astro, script).** Thay toàn bộ `<script>` (dòng 39–133). Tạo logic như sau:

```ts
import { filterAndSort, type ActiveFilter, type FilterItem, type PriceBucket, type SortKey } from '../lib/filter';

let filter: ActiveFilter = { mode: 'all' };
let price: PriceBucket = 'all';
let sort: SortKey = 'default';
let items: FilterItem[] = [];
let catalogLoaded = false;
const cardMap = new Map<string, HTMLElement>();
```

- Nếu `!hasProducts`, script `return` ngay đầu, không fetch (tránh hiện hai thông báo rỗng).
- Đọc DOM: `#search-input`, `#price-select`, `#sort-select`, `#category-chips .chip`, `.space-card`, `#filter-bar`, `#khong-gian`, `#filter-details`, `#filter-count`, `#filter-label`, `#filter-label-text`, `#filter-label-clear`, `#product-grid`, `#empty-state`, `#reset-filters`. Mọi phần tử có thể không tồn tại (khi `!hasProducts`): dùng `?.` và `if (!grid) return;` trước khi chạy.
- Đăng ký `cardMap` từ `[data-product-card]` (giữ như dòng 68–70).
- `applyFilters()`: nếu `!catalogLoaded` thì return (dòng 74 cũ). Lấy `query = searchInput?.value ?? ''`. Gọi `const result = filterAndSort(items, { query, filter, price, sort })`. Cập nhật thẻ (`el.hidden`, `grid.appendChild`) như dòng 97–104 cũ. `emptyState.hidden = result.length > 0`.
- `syncUi()`: cập nhật `aria-pressed` trên chip (`b.setAttribute('aria-pressed', String(...))` theo `filter`), `#filter-label` (`hidden` khi `filter.mode === 'all'`, còn lại có text `Đang lọc: ${name}` với `name` là `data-category-name` (mode `category`) hoặc `data-space-title` (mode `space`)), và `#filter-count` với `N = (filter.mode !== 'all' ? 1 : 0) + (price !== 'all' ? 1 : 0) + (sort !== 'default' ? 1 : 0)` (text `(N)` khi N > 0, rỗng khi N = 0).
- Chip: click đặt `filter = { mode: 'category', categoryId }` (với `Tất cả` là `{ mode: 'all' }`), rồi gọi `syncUi()` và `applyFilters()`.
- Thẻ Không gian sống: click đặt `filter = { mode: 'space', spaceId, categoryIds }` với `categoryIds = data-category-ids.split(' ')`, rồi `document.getElementById('san-pham')?.scrollIntoView()` (hoặc để link neo làm việc; chọn một cách, nên dùng `scrollIntoView` và giữ `scroll-margin-top`).
- `#filter-label-clear` và `#reset-filters` gọi `resetAll()`: `filter = { mode: 'all' }`, `price = 'all'`, `sort = 'default'`, `searchInput.value = ''`, đặt select về giá trị mặc định, `syncUi()`, `applyFilters()`. Nút `#reset-filters` theo D10 và spec 6.1 mục 5.
- `#price-select` và `#sort-select` đặt `price`/`sort` rồi `syncUi()` và `applyFilters()`.
- `searchInput` `input` gọi `applyFilters()`.
- Tải catalog:
  - `fetch('/catalog.json')`, `then` kiểm `res.ok`, gán `items = data.products`, `catalogLoaded = true`, rồi `applyFilters()`.
  - `catch`: ẩn `#filter-bar`, `#khong-gian`, và `.header-search` (D25, #48). Giữ SSR grid. Không xóa thẻ.
  - Nếu `products` trong catalog.json là `[]` thì `applyFilters()` cho `emptyState` bật, nhưng `#empty-catalog` đã hiển thị từ markup; xác nhận không có `.product-card` hiển thị.

**Bước 5.7 (index.astro, bỏ `.active`).** Sau khi script dùng `aria-pressed`, bỏ class `active` khỏi chip trong markup và xóa rule `.chip.active` ở `global.css` (D3). Kiểm: `grep -n "chip active\|\.chip\.active" storefront/src/pages/index.astro storefront/src/styles/global.css` phải không có kết quả.

**Bước 5.8 (Hero có điều kiện, kiểm chứng).** `grep -n "hero-living-room" storefront/src` phải không có kết quả ở bước này, vì pha 5 không đưa ảnh vào (#47).

**Bước 5.9 (kiểm chứng).**

```bash
cd D:/static-shop-cms
grep -n "aria-pressed" storefront/src/pages/index.astro
grep -n "from '../lib/filter'" storefront/src/pages/index.astro
grep -n "newest" storefront/src/pages/index.astro && echo "FAIL" || echo "OK no newest"
grep -n "as const" storefront/src/site.config.ts && echo "FAIL" || echo "OK"
```

Sau `bash scripts/integration.sh` (bước build của pha 5 dùng cùng cơ chế), kiểm `storefront/dist/index.html`:
- Có đúng một `<h1>` (D24, #56).
- `id="sort-select"` và `id="price-select"` mỗi cái đúng một lần (spec mục 6.1 mục 5).
- `id="empty-catalog"` không có thuộc tính `hidden` khi có sản phẩm trong snapshot seeded.

**Tiêu chí chấp nhận pha 5:**
- Kiểm tay trên `astro preview` với dữ liệu seeded (mục 2.7), theo nhóm lọc trong mục 9 của spec: tìm `ban an` không dấu khớp đúng; `zzzzz` cho `#empty-state` hiện và 0 `.product-card` hiển thị; "Xóa bộ lọc" đưa mọi state về mặc định; chip, nhãn "Đang lọc", summary "(N)".
- Với `STUB_MODE=no-products` (mục 2.6): `#empty-catalog` hiện, không có `.filter-bar` và không có `#product-grid` hiển thị, và không có nút "Xóa bộ lọc".
- Với `STUB_MODE=sparse-category` (mục 2.6): chip "Chưa có hàng" không có trong DOM.
- Chặn `/catalog.json` trong DevTools rồi tải lại: `#filter-bar`, `#khong-gian`, `.header-search` ẩn, lưới SSR đủ sản phẩm.

**Cổng pha 5:** cổng chung, cộng `npm test` (đủ `filter.test.ts` và `catalog.test.ts`), cộng kiểm tay ở trên. Ghi kết quả kiểm tay vào báo cáo.

---

### Pha 6: trang chi tiết, 404, placeholder và favicon

**File:**
- `storefront/src/pages/san-pham/[slug].astro`
- `storefront/src/pages/404.astro`
- `storefront/public/placeholder-product.svg`
- `storefront/public/favicon.svg`
- `storefront/src/styles/global.css` (rule thanh CTA, body.page-product)

Nguồn đối chiếu: `[slug].astro` hiện 236 dòng. Frontmatter dòng 1–36. Markup gallery dòng 57–89. Khối giá và nút dòng 92–112. Biến thể dòng 114–137. Script dòng 166–234.

**Bước 6.1 (frontmatter).**
- Thêm `import { siteConfig } from '../../site.config';` (sau dòng 4).
- Đổi `initialOutOfStock` (dòng 26–27) thành `isOos` với cùng biểu thức. Cập nhật mọi chỗ dùng: dòng 35 (không đổi), dòng 109 (`hidden={!isOos}`).
- Thêm `const ogImage = product.coverUrl === PLACEHOLDER_IMAGE ? siteConfig.defaultOgImage : product.coverUrl;` (spec 5.4, D22).
- Thêm `const hasCta = Boolean(siteConfig.contact.hotlineTel || siteConfig.contact.zaloUrl);` (spec 6.2, #23).
- Thêm `const hasVariants = product.variants.length > 0;`.

**Bước 6.2 (og:image, dòng 41).** `ogImage={product.coverUrl}` đổi thành `ogImage={ogImage}`.

**Bước 6.3 (gallery, dòng 59–68).** Ảnh chính giữ thứ tự `width="840" height="840" fetchpriority="high" decoding="async"` (ci-assert.mjs:69), thêm `onerror` sau cùng:

```astro
      <img
        id="main-image"
        src={initialImage}
        alt={product.name}
        class="main-image"
        width="840"
        height="840"
        fetchpriority="high"
        decoding="async"
        onerror="this.onerror=null;this.src='/placeholder-product.svg'"
      />
```

Thumbnail (dòng 72–77): thêm `aria-pressed={url === initialImage ? 'true' : 'false'}` và đổi `aria-label` giữ nguyên. Giữ `width="64" height="64" loading="lazy" decoding="async"` trên `<img>` con (dòng 81–84).

**Bước 6.4 (biến thể, dòng 121–129).** Mỗi `<button class="variant-btn ...">` thêm:
- `data-variant-name={v.name}`
- `aria-pressed={isSelected ? 'true' : 'false'}`
- Giữ `data-variant-id`, `data-price`, `data-original-price`, `data-image-url`, `data-status` (spec 6.2).

**Bước 6.5 (khối giá, dòng 95–112).** Giữ nguyên `#price-current`, `#price-original`, `#price-badge`, `#price-oos-badge`. Đổi `id="price-oos-badge"` và `hidden` theo `isOos`.

**Bước 6.6 (thanh CTA).** Chèn ngay sau `</article>` (dòng 141), khi `hasCta`. Thanh CTA là một `<nav>` duy nhất (spec 6.2), đặt ngoài `<article>` để `position: fixed` không bị ràng buộc bởi grid của `.detail-card`:

```astro
  {hasCta && (
    <nav class="cta-bar" aria-label="Liên hệ nhanh">
      <div class="cta-row cta-row-1">
        <span class="cta-price" id="cta-price">{formatVnd(initialPrice)}</span>
        {hasVariants && (
          <span class="cta-context" id="cta-context">Đang xem: {initialVariant?.name} · {formatVnd(initialPrice)}</span>
        )}
      </div>
      <div class="cta-row cta-row-2">
        {siteConfig.contact.hotlineTel && (
          <a class="btn-primary" href={`tel:${siteConfig.contact.hotlineTel}`}>Gọi điện</a>
        )}
        {siteConfig.contact.zaloUrl && (
          <a
            class="btn-outline"
            href={siteConfig.contact.zaloUrl}
            data-cta-zalo
            data-label-default="Nhắn Zalo"
            data-label-oos="Hỏi khi có hàng"
          >{isOos ? 'Hỏi khi có hàng' : 'Nhắn Zalo'}</a>
        )}
      </div>
    </nav>
  )}
```

Lưu ý: `hotlineTel` là `+84386407120`, `tel:` dùng đúng giá trị này (spec 9, "Liên hệ và chia sẻ"). Hiển thị số là `hotlineDisplay` ở footer, không ở đây. Hàng 1 luôn có `.cta-price` vì nó là giá hiện tại.

Ghi chú: `cta-context` chỉ render khi có biến thể (spec 6.2 "Dòng Đang xem"). Khi không có biến thể, hàng 1 chỉ còn giá.

**Bước 6.7 (ShareButton).** Giữ `<ShareButton title={product.name} />` nằm trong cột thông tin dưới chọn biến thể (dòng 139, không đổi). Spec 6.2: Chia sẻ inline, không trong thanh CTA.

**Bước 6.8 (mô tả và specs).** Giữ nguyên dòng 143–164, chỉ đổi cỡ chữ ở CSS (pha 1). Mô tả `white-space: pre-line` (spec 6.2).

**Bước 6.9 (script, dòng 166–234).** Thay toàn bộ `<script>`. Logic:

- Các biến và hàm cũ giữ tên: `mainImg`, `thumbBtns`, `variantBtns`, `priceCurrent`, `priceOriginal`, `priceBadge`, `priceOosBadge`, `formatVnd`, `defaultImage`, `productStatus`.
- Thêm: `ctaPrice = document.getElementById('cta-price')`, `ctaContext = document.getElementById('cta-context')`, `ctaZalo = document.querySelector<HTMLAnchorElement>('[data-cta-zalo]')`, `ctaBar = document.querySelector<HTMLElement>('.cta-bar')`.
- `setMainImage(src)` theo spec 6.2 (mục "Xử lý lỗi ảnh khi đổi src"):

```ts
function setMainImage(src: string) {
  if (!mainImg || !src) return;
  mainImg.onerror = () => { mainImg.onerror = null; mainImg.src = '/placeholder-product.svg'; };
  mainImg.src = src;
  thumbBtns.forEach((t) => {
    const on = t.dataset.thumbUrl === src;
    t.classList.toggle('active', on);
    t.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}
```

- Khi chọn biến thể (thay toàn bộ handler dòng 195–233), theo spec 6.2 và #77:
  1. Đánh dấu `active` và `aria-pressed` cho nút biến thể.
  2. Đọc `price`, `original`, `isOos = productStatus === 'out_of_stock' || btn.dataset.status === 'out_of_stock'`, `discount` (như cũ).
  3. Ghi `priceCurrent`, `priceOriginal`, `priceBadge`, `priceOosBadge` (như cũ).
  4. Ghi `ctaPrice.textContent = formatVnd(price)`.
  5. Nếu `ctaContext` có: `ctaContext.textContent = `Đang xem: ${btn.dataset.variantName} · ${formatVnd(price)}``.
  6. Nếu `ctaZalo`: `ctaZalo.textContent = isOos ? ctaZalo.dataset.labelOos! : ctaZalo.dataset.labelDefault!`. Dùng `?? ''` thay cho `!`.
  7. `setMainImage(btn.dataset.imageUrl || defaultImage)` (như cũ, dòng 231).
- Khi `ctaBar` có: `ResizeObserver` ghi `--cta-h`:

```ts
if (ctaBar) {
  const apply = () => document.documentElement.style.setProperty('--cta-h', `${ctaBar.offsetHeight}px`);
  new ResizeObserver(apply).observe(ctaBar);
  apply();
}
```

Lưu ý: ở ≥768px `.cta-bar` là `static` và vẫn đo được. CSS chỉ dùng `--cta-h` trong media dưới 768px (spec 6.2), nên giá trị ở desktop không gây lệch.

**Bước 6.10 (CSS, thanh CTA và trang chi tiết).** Thêm vào `global.css`:

```css
body.page-product .site-header { position: static; }
body.page-product { --header-h: 0px; }

.cta-bar {
  background: var(--surface);
  padding: 8px max(16px, env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cta-row {
  display: flex;
  gap: 8px;
  min-width: 0;
}

.cta-row-1 {
  align-items: baseline;
  justify-content: space-between;
}

.cta-price,
.cta-context {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.cta-price {
  color: var(--primary);
  font-weight: 600;
  font-size: 16px;
}

.cta-context {
  color: var(--muted-text);
  font-size: 14px;
}

.cta-row-2 > * {
  flex: 1 1 0;
}

@media (max-width: 767px) {
  .cta-bar {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    border-top: 1px solid var(--border);
    z-index: 40;
  }
  body.page-product {
    padding-bottom: var(--cta-h);
  }
}

@media (min-width: 768px) {
  .cta-bar {
    position: static;
    padding: 0;
    background: none;
  }
  .cta-row-1 { display: none; }
}
```

Ghi chú: `.cta-bar` dưới 768px có `padding` safe-area theo spec 4.4 và 6.2 (thứ tự trên, phải, dưới, trái). `.cta-row-1` ẩn từ 768px (#59). `.cta-price` ở hàng 1 có `white-space: nowrap` + `overflow: hidden` + ellipsis (#76). `body.page-product` `padding-bottom` chỉ dưới 768px (spec 6.2). `.toast` bottom dưới 768px đã dùng `--cta-h` từ pha 4.

**Bước 6.11 (404.astro, dòng 9).** Đổi `class="share-btn"` thành `class="btn-primary"` (spec 6.3, #36). Không đổi nội dung chữ.

**Bước 6.12 (placeholder-product.svg).** Thay màu theo spec 4.5. Bốn thay đổi, mỗi thay đổi là một chuỗi cần thay bằng `file_edit` hoặc sửa tay, không đổi viewBox hay hình dạng:
- `<rect width="600" height="600" fill="#f1f5f9"/>` đổi `fill` thành `#E9E3D8`.
- `<rect x="210" y="210" width="180" height="140" rx="16" fill="#cbd5e1"/>` đổi `fill` thành `#D8CDBA`.
- `<circle cx="265" cy="260" r="18" fill="#f1f5f9"/>` đổi `fill` thành `#E9E3D8`.
- `<path d="M225 335l55-55 38 38 25-25 32 42z" fill="#94a3b8"/>` đổi `fill` thành `#A47B52`.
- `<text ... fill="#64748b" ...>` đổi `fill` thành `#59554E`.

Đây là các giá trị hex được phép trong file SVG (spec 4.3, ngoại lệ duy nhất).

**Bước 6.13 (favicon.svg).** `<rect width="64" height="64" rx="14" fill="#ee4d2d"/>` đổi `fill` thành `#292820` (spec 4.5, #14, Q5). Glyph trắng `#fff` giữ nguyên.

**Bước 6.14 (kiểm chứng).**

```bash
cd D:/static-shop-cms
grep -n "isOos\|initialOutOfStock" storefront/src/pages/san-pham/\[slug\].astro
grep -n "onerror" storefront/src/pages/san-pham/\[slug\].astro
grep -n "cta-bar" storefront/src/pages/san-pham/\[slug\].astro
grep -n "btn-primary" storefront/src/pages/404.astro
grep -c "#ee4d2d" storefront/public/favicon.svg && echo "FAIL" || echo "OK favicon"
grep -c "#f1f5f9\|#64748b\|#cbd5e1\|#94a3b8" storefront/public/placeholder-product.svg && echo "FAIL" || echo "OK placeholder"
```

Thêm, sau `integration.sh`, trên `dist/san-pham/ao-thun/index.html`:
- Ảnh chính có `onerror` và có `width="840" height="840" fetchpriority="high" decoding="async"` theo thứ tự.
- `.cta-bar` đúng một lần trong HTML.

**Tiêu chí chấp nhận pha 6:**
- Các lệnh grep ở 6.14 cho kết quả đúng.
- Đo `.cta-bar` ở 375px trong DevTools (device mode, không fullscreen): chạy `document.querySelector('.cta-bar').offsetHeight` trong console, ghi số. Ngưỡng `≤ 120px` (#59). Nếu vượt, dừng và sửa padding hoặc cỡ chữ trước khi qua cổng.
- Chọn biến thể ở 375px: `#price-current` và `.cta-price` cùng giá; nhãn Zalo đổi giữa "Nhắn Zalo" và "Hỏi khi có hàng" theo `isOos`; `href` không đổi (#77).

**Cổng pha 6:** cổng chung, cộng `integration.sh`, cộng đo `.cta-bar` ở 375px (≤ 120px).

---

### Pha 7: hero (chỉ khi Q2 được duyệt)

**Điều kiện vào pha 7:** chủ shop trả lời Q2 là đồng ý dùng ảnh, và Q1 cung cấp nội dung hero. Nếu không, bỏ qua pha 7. Pha 1 đến 6 ship được (spec 8.5).

**File:**
- `docs/assets-src/hero-living-room.png` (bản gốc, mới, không deploy)
- `storefront/public/hero-living-room.png` (copy từ bản gốc)
- `storefront/src/site.config.ts` (điền `hero.*`, `defaultOgImage`, `tagline`, `description` theo Q1)

**Bước 7.1 (lấy bản gốc).** Không lấy từ thư mục Temp (spec 4.5, #66). Nhận bản PNG gốc từ chủ shop hoặc từ bản đã lưu trước khi duyệt. Đặt vào `docs/assets-src/hero-living-room.png`. Nếu thư mục chưa có, tạo `docs/assets-src/` (không nằm trong `public/`).

**Bước 7.2 (kiểm bản gốc).** Đọc kích thước từ IHDR (không dùng công cụ xem ảnh):

```bash
cd D:/static-shop-cms
node -e "const b=require('fs').readFileSync('docs/assets-src/hero-living-room.png');console.log('w',b.readUInt32BE(16),'h',b.readUInt32BE(20),'bytes',b.length)"
```

Kỳ vọng: `w 1280 h 720`, dung lượng khớp bản đã đo (1.414.209 byte) nếu cùng file. Ghi kết quả vào báo cáo. Không nén, không resize, không upscale (A6, #66).

**Bước 7.3 (copy).** `cp docs/assets-src/hero-living-room.png storefront/public/hero-living-room.png`. Kiểm bằng `cmp` rằng hai file giống nhau byte-to-byte.

**Bước 7.4 (site.config.ts).** Điền theo Q1 và spec 5.1:
- `hero.image: '/hero-living-room.png'` (#75, nguồn duy nhất).
- `defaultOgImage: '/hero-living-room.png'` (spec 5.4, #47).
- `hero.title`, `hero.subtitle`, `hero.eyebrow`, `hero.ctaLabel`, `tagline`, `description`, `announcement`, `brandStory.body`, `commitments`: chỉ điền nội dung do chủ shop cung cấp (Q1, Q4). Không tự viết (#53, A2). Trường nào chủ shop chưa cung cấp thì để rỗng và ẩn (spec 5.2).
- Nếu `description` vẫn là tên shop, ghi rõ trong báo cáo là placeholder chờ Q1 (spec 5.1).

**Bước 7.5 (kiểm chứng).**

```bash
cd D:/static-shop-cms
grep -rn "hero-living-room" storefront/src
```

Kỳ vọng: chỉ có `storefront/src/site.config.ts` (checklist mục 9, #75). Template không chứa tên file.

**Tiêu chí chấp nhận pha 7:**
- `storefront/dist/index.html` có `<section class="hero">`, `<img class="hero-img" ... fetchpriority="high" decoding="async">` không có `loading`, và `alt` đúng `hero.imageAlt`. Có đúng một `<h1>`.
- `og:image` trang chủ trỏ về `hero-living-room.png` (kiểm bằng `grep -o 'og:image" content="[^"]*"' storefront/dist/index.html`).
- Trên `/san-pham/...`, og:image là `coverUrl` của sản phẩm, không phải `defaultOgImage`, trừ khi sản phẩm chưa có ảnh (spec 5.4).
- Kiểm tay: 375px và 1280px, ảnh không vỡ layout, CLS không tăng (khung 4:3 hoặc 16:9 cố định).
- Focus trên hero dùng `--on-primary` (spec #60): Tab tới nút CTA của hero, viền focus có màu trắng.

**Cổng pha 7:** cổng chung, `integration.sh`, và các mục hero và og:image ở trên.

---

### Tóm tắt commit theo pha

| Pha | Commit gợi ý | Số file | Điều kiện |
|---|---|---|---|
| 1 | `style(storefront): replace palette and type scale` | 1 | Cổng chung |
| 2 | `feat(storefront): add SiteConfig interface and brand data` | 1 | Cổng chung, không TS2367 |
| 3 | `feat(storefront): add pure catalog filter with tests` | 2 | `filter.test.ts` xanh (TDD) |
| 4 | `feat(storefront): add layout hooks, card fallback, and share toast` | 4 | Cổng chung và `integration.sh` |
| 5 | `feat(storefront): add home filters, chips and hero markup` | 2 | Cổng chung, kiểm tay mục 9 |
| 6 | `feat(storefront): add two-row CTA bar and product fallbacks` | 5 | Cổng chung, đo 375px ≤ 120px |
| 7 | `feat(storefront): add approved hero image` | 3 | Q1, Q2 đã duyệt |

Số file đụng tới (tính theo đường dẫn đã liệt kê ở từng pha): xem mục 7.

---


---

## 5. Rủi ro và điểm mở

Mỗi rủi ro có cách kiểm và cách xử lý nếu sai. Mục "Chưa kiểm được ở bước này" nghĩa là cần thiết bị hoặc môi trường khác.

| # | Rủi ro / điểm mở | Cách kiểm chứng | Xử lý nếu sai |
|---|---|---|---|
| R1 | `<script is:inline>` trong `<head>` có được Astro giữ nguyên không (spec #74) | Sau build: `sed -n '/<head>/,/<\/head>/p' storefront/dist/index.html` có `classList.add('js')`, không có `type="module"` hay `src` | Nếu Astro vẫn gom, dừng pha 4 và ghi lại. Không chuyển sang `<script>` thường vì sẽ mất cơ chế `js` (spec #74) |
| R2 | `display: contents` trên `<details>` ở desktop, hành vi khác nhau giữa Chrome và Safari (spec 6.1 mục 5) | Kiểm tay Chrome và Safari từ 768px. `summary` đã `display: none`, cả hai select phải hiện | Nếu Safari lỗi, bỏ `contents`, để `<details>` là khối và đặt `open` cố định ở desktop |
| R3 | Toast `role="status"` luôn trong DOM có được trình đọc màn hình đọc không (spec #57) | Kiểm tay NVDA (Windows) và VoiceOver (iOS/macOS), spec mục 9 | Chưa kiểm được ở bước này nếu không có thiết bị. Ghi rõ là "chưa kiểm" |
| R4 | `[hidden]` bị `display` của class khác ghi đè | Pha 1 thêm `[hidden] { display: none !important; }`. Sau build, `#empty-state` có `hidden` khi có sản phẩm (kiểm bằng `grep` trong `dist/index.html`) | Nếu vẫn thấy, kiểm rule nào có `display` cao hơn trong DevTools |
| R5 | `onerror` viết trong markup Astro có bị escape `'` không | `grep -n "onerror" storefront/dist/san-pham/ao-thun/index.html`. Chuỗi `this.onerror=null;this.src='/placeholder-product.svg'` phải nguyên vẹn | Nếu bị escape, chuyển sang listener trong `<script>` có `addEventListener('error', ...)` |
| R6 | Chiều cao header ở 375px có thể vượt ước tính 100px (spec 4.2) vì thêm hàng nav (D1) | Ở 375px trang chủ, chạy `document.querySelector('.site-header').offsetHeight` và ghi số | Nếu lớn hơn 140px, dừng và hỏi chủ sản phẩm (gọn nav, ẩn nav, hay chấp nhận) |
| R7 | Ảnh hero PNG 1,4 MB (A6) làm LCP chậm | Đo bằng DevTools Performance ở 375px với tốc độ mạng chậm, ghi số | Ghi nhận rủi ro. Không nén, không resize trong plan này (A6, #66). Nén là việc riêng |
| R8 | D25: mở rộng so với spec, ẩn `.header-search` khi catalog lỗi | Chặn `/catalog.json` trong DevTools, tải lại, kiểm `.header-search` ẩn | Chủ sản phẩm có thể bác. Khi đó bỏ D25 và ghi lại ô tìm kiếm là điều khiển chết |
| R9 | `ShareButton.astro:30` có hint `execCommand` deprecated (có sẵn) | `npm run check` vẫn 0 errors | Không gỡ trong plan này. Ghi hint vẫn còn |
| R10 | og:image 16:9 khác 1,91:1 (A10, #72) | Chạy công cụ debug Facebook hoặc tương đương nếu có. Zalo chưa kiểm | Ghi nhận. Không tạo ảnh mới |
| R11 | `scripts/integration.sh` chưa chạy trên Windows Git Bash trong plan này (chưa đo) | Chạy lần đầu: `git status` trước và sau. Sau khi xong, không được còn `*.integration-bak`, `worker/wrangler.toml`, `worker/.dev.vars`, `storefront/.env` là file mới ngoài ý muốn | Nếu lỗi do Windows (kill tree, đường dẫn), ghi lỗi. Dùng job `integration` trên Ubuntu CI làm cổng chính |
| R12 | Spec chưa được duyệt; chưa có builder check độc lập (spec 8.4) | Chủ sản phẩm xác nhận spec v1.5 trước khi bắt đầu pha 1 (mục 2.0) | Không bắt đầu pha 1 |
| R13 | Q1 đến Q5 chưa trả lời (tagline, hero, og:image, địa chỉ, favicon) | Mục 10 của spec | Pha 1 đến 6 ship được khi Q2 chưa duyệt (spec 8.5). `description` vẫn là tên shop (spec 5.1) |
| R14 | Nhãn nav (D2), nhãn "Đang lọc" (D5), và quyết định D1, D21 là của plan, không phải spec | Chủ sản phẩm duyệt cùng spec | Đổi trong `BaseLayout.astro` và `index.astro` |
| R15 | D10: `#empty-catalog` lệch id so với `#empty-state` trong spec | Đối chiếu với spec 6.1 mục 5 và #68 | Gộp hai thẻ nếu chủ sản phẩm muốn đúng id. Hành vi không đổi |

---

## 6. Checklist kiểm thử thủ công

Căn cứ: spec mục 9. Mục này chỉ liệt kê những gì cần làm tay. Mỗi mục ghi kết quả thật (đạt, lỗi, hoặc "chưa kiểm") vào báo cáo cuối. Không ghi "đạt" cho mục chưa làm.

| Hạng mục | Cách làm | Điều kiện đạt | Ghi chú thiết bị |
|---|---|---|---|
| 375px | DevTools device mode 375×667, `astro preview` với seeded | Không tràn ngang (`scrollWidth <= clientWidth`), `.cta-bar` ≤ 120px (#59), giá và "Đang xem" nằm gọn | Ghi kích thước `.cta-bar` và `--header-h` |
| 414px | Cùng cách, 414 | Không tràn ngang | Trang chủ, chi tiết có tên dài, 404, empty state (spec mục 9) |
| Zalo in-app (Android và iOS) | Gửi link preview vào Zalo, mở trong trình duyệt của Zalo | `.cta-bar` đúng vị trí, không che footer, `navigator.share` thường không có, chia sẻ rơi về clipboard (A7) | Cần thiết bị thật. Nếu không có, ghi "chưa kiểm" |
| Safari iOS | Mở bản preview trên iPhone | `env(safe-area-inset-bottom)` đúng, `<details>` mở đúng (A11) | Cần thiết bị thật |
| Trình đọc màn hình | NVDA trên Windows: bấm Chia sẻ, nghe thông báo. VoiceOver cho iOS/macOS | Thông báo "Đã sao chép liên kết" được đọc (R3) | Cần thiết bị. Không tự động hóa |
| Focus trên hero | Tab tới nút CTA của hero khi `hero.title` có nội dung (sau pha 7) | Viền focus màu trắng (`--on-primary`), đo được ≥ 3:1 (#60) | Chỉ có sau pha 7. Trước đó ghi "không áp dụng" |
| Ảnh lỗi (lưới) | DevTools Network, chặn một URL `media.example.test` của sản phẩm `ao-thun`, tải lại trang chủ | Thẻ hiện placeholder một lần, không lặp | Kiểm cả lần tải đầu (SSR) |
| Ảnh lỗi (chi tiết) | Chặn ảnh chính của `ao-thun`, tải lại trang chi tiết | Placeholder một lần (`onerror` markup SSR, R5) | |
| Ảnh lỗi (đổi biến thể) | Chọn biến thể có `image_url` bị chặn | Placeholder một lần, không lặp (#30) | |
| Empty (lọc ra 0) | Gõ `zzzzz` trên trang chủ seeded | `#empty-state` hiện, 0 `.product-card` hiển thị, nút "Xóa bộ lọc" đưa về mặc định | |
| Products rỗng | `STUB_MODE=no-products` (mục 2.6) | `#empty-catalog` hiện, không có `.filter-bar`, không có nút "Xóa bộ lọc" (#68) | |
| Thiếu cấu hình liên hệ | Tạm sửa `storefront/src/site.config.ts`: đặt `hotlineTel` và `zaloUrl` là `''`, build và kiểm, rồi khôi phục bằng `git restore`. Không commit | `.cta-bar` ẩn, footer không có dòng trống, không có link `tel:` hay Zalo giả (spec mục 7) | Thử riêng từng trường: chỉ bỏ `hotlineTel`, rồi chỉ bỏ `zaloUrl` |
| Catalog lỗi | Chặn `/catalog.json` trong DevTools, tải lại trang chủ | `.filter-bar`, `#khong-gian`, `.header-search` ẩn; lưới SSR đủ sản phẩm (#48, D25) | |
| Tắt JS | DevTools tắt JavaScript, tải lại trang chủ | `.filter-bar` ẩn (`html:not(.js)`), lưới SSR đủ (#65) | |
| Tương phản | Script inline tính lại bảng mục 4.1 (không lưu repo) | Mọi cặp chữ ≥ 4,5:1 (spec #54, #64) | Đã đo ở bước lập plan, khớp spec (mục 7) |

---

## 7. Tổng hợp file

Chỉ các file dưới đây được đụng tới. Mọi đường dẫn tính từ root repo.

| # | File | Pha | Loại |
|---|---|---|---|
| 1 | `storefront/src/styles/global.css` | 1, 4, 5, 6 | Sửa |
| 2 | `storefront/src/site.config.ts` | 2, 7 | Sửa |
| 3 | `storefront/src/lib/filter.ts` | 3 | Mới |
| 4 | `storefront/src/lib/filter.test.ts` | 3 | Mới |
| 5 | `storefront/src/layouts/BaseLayout.astro` | 4 | Sửa |
| 6 | `storefront/src/components/ProductCard.astro` | 4 | Sửa |
| 7 | `storefront/src/components/ShareButton.astro` | 4 | Sửa |
| 8 | `storefront/src/pages/index.astro` | 5 | Sửa (thay toàn bộ) |
| 9 | `storefront/src/pages/san-pham/[slug].astro` | 6 | Sửa |
| 10 | `storefront/src/pages/404.astro` | 6 | Sửa |
| 11 | `storefront/public/placeholder-product.svg` | 6 | Sửa |
| 12 | `storefront/public/favicon.svg` | 6 | Sửa |
| 13 | `storefront/public/hero-living-room.png` | 7 | Mới (chỉ khi Q2 duyệt) |
| 14 | `docs/assets-src/hero-living-room.png` | 7 | Mới, không deploy (chỉ khi Q2 duyệt) |
| 15 | `docs/superpowers/plans/2026-12-20-wood-furniture-redesign.md` | Plan này | Mới |

Không đụng: `worker/**`, `storefront/src/lib/catalog.ts`, `storefront/src/lib/env.ts`, `storefront/astro.config.mjs`, `storefront/package.json`, `package.json`, `scripts/**`, `.github/**`. Không thêm dependency.

Tổng: 12 file trong pha 1 đến 6, cộng 2 file ảnh ở pha 7, cộng plan. Đếm theo bảng này (đối chiếu bằng `git diff --stat` sau mỗi pha).

---

## 8. Cách hoàn tất

1. Thực thi theo pha 1 đến 7 (mục 4). Mỗi pha một commit, message tiếng Anh theo Conventional Commits, kết thúc bằng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
2. Không merge vào `main` trong plan này. Không push.
3. Trước khi merge (sau pha cuối đã duyệt, hoặc khi dừng ở pha đã duyệt):
   - `git fetch origin` rồi `git rev-parse --short origin/main`.
   - Nếu khác `0398961`, rebase nhánh lên `origin/main` trước khi merge (spec 8.3). Hiện không cần rebase.
   - Chạy lại toàn bộ cổng chung và `bash scripts/integration.sh` sau rebase.
4. Báo cáo cuối cần có: `.cta-bar` đo ở 375px, `--header-h` đo ở 375px, kết quả script tương phản, kết quả từng mục mục 6 (đạt, lỗi, hoặc chưa kiểm), và danh sách R đã xử lý hoặc còn mở.
5. Checkbox không dùng làm bằng chứng hoàn thành (spec mục 8.3, "Chưa xác minh"). Bằng chứng là kết quả lệnh và file thật.
