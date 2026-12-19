# Đặc tả thiết kế: Redesign Storefront Nội Thất Gỗ — Xưởng Gỗ Sơn Hải

**Phiên bản:** 1.1 (bản đã xử lý vòng review)
**Trạng thái:** Chờ duyệt. Chủ shop cần xác nhận nội dung biên tập (tagline, hero, ảnh) trước khi go-live.
**Repo:** `static-shop-cms`, căn cứ `main` @ `0398961` (`v0.2.1`, Astro `^7.5.2`, SSG)
**Nhánh triển khai:** `feat/wood-furniture-redesign`
**Ngày lập:** 20/12/2026
**Nguồn:** Bản nháp Phương án A (Pure YAGNI) đã chốt hướng đi; kết quả review đã được đưa vào mục 8.2.

> Ghi chú về bản nháp gốc: bản nháp ghi trạng thái `APPROVED` dựa trên các vai trò mô phỏng (Constraint Guardian, User Advocate, Integrator). Đó không phải là phê duyệt của chủ shop, nên bản 1.1 này đặt lại trạng thái thành *Chờ duyệt*.

---

## 1. Tóm tắt hiểu biết (Understanding Summary)

- **Sản phẩm:** Thiết kế lại giao diện storefront tĩnh của `static-shop-cms` cho **Xưởng Gỗ Sơn Hải**, phong cách *Modern Natural Furniture, Minimalist Luxury*. Thay thế giao diện mẫu màu cam (`--brand: #ee4d2d`) hiện tại bằng bảng màu gỗ trung tính.
- **Mục tiêu:** Đặt ảnh sản phẩm và vân gỗ ở trung tâm. Dẫn khách tới liên hệ nhanh qua **Gọi điện / Zalo / Chia sẻ**.
- **Đối tượng:** Khách gia đình tại Việt Nam tìm hiểu mẫu, kích thước, chất liệu và giá trước khi liên hệ. Ưu tiên mobile, gồm cả trình duyệt trong Zalo.
- **Ràng buộc kiến trúc:** Giữ Astro SSG (`output: 'static'`, `trailingSlash: 'always'`) trên Cloudflare Pages. Không sửa `worker/`. Không đổi schema D1 hay `GET /api/build/catalog`. Không thêm npm dependency. CSS thuần trong `storefront/src/styles/global.css`.
- **Phạm vi P0:** Design system có token đạt WCAG 2.1 AA cho chữ; trang chủ có lọc; trang chi tiết có thanh CTA đáy trên mobile; sửa bug empty state do thiếu `[hidden]`; fallback ảnh SVG; responsive.
- **Ngoài phạm vi (YAGNI):** giỏ hàng, thanh toán, phí vận chuyển hay lắp đặt, tài khoản người dùng, đánh giá, wishlist/localStorage, nút copy thông tin biến thể, route `/danh-muc/[slug]/` riêng, tự trích xuất bộ lọc từ `specs`, Tailwind.
- **Thông tin kinh doanh đã cung cấp (dùng nguyên văn):**
  - `name`: `Xưởng Gỗ Sơn Hải`
  - `contact.hotlineDisplay`: `0386 407 120`
  - `contact.hotlineTel`: `+84386407120`
  - `contact.zaloUrl`: `https://zalo.me/0386407120`
- **Chưa có, để trống và ẩn:** địa chỉ, giờ mở cửa, câu chuyện thương hiệu, cam kết dịch vụ. Không bịa nội dung cho các mục này.

---

## 2. Sự thật kỹ thuật đã xác minh (`v0.2.1`, commit `0398961`)

Phương pháp: đọc mã nguồn trực tiếp và đối chiếu với bản nháp. Ở bước viết spec này chưa chạy `npm run build` hay test. Các mục đánh dấu **⚠** là chỗ bản nháp gốc sai hoặc thiếu so với mã hiện tại.

| # | Khẳng định trong bản nháp | Kết quả kiểm chứng | Bằng chứng |
|---|---|---|---|
| 1 | Không có npm workspaces; storefront là vanilla CSS, không có icon lib | Đúng. Root `package.json` không có `workspaces`. `storefront/package.json` chỉ có `astro`, `@astrojs/check`, `@astrojs/sitemap`, `typescript`, `vitest`. | `package.json`, `storefront/package.json` |
| 2 | Status sản phẩm `active \| out_of_stock \| hidden`; `hidden` bị lọc khi publish | Đúng. Snapshot dùng `WHERE status != 'hidden'`. | `worker/src/types.ts`, `worker/src/publish.ts:54,92` |
| 3 | Không có `in_stock` boolean | Đúng. Không có `in_stock` trong `worker/src` và `storefront/src`. | tìm kiếm chuỗi |
| 4 | `description` là plain text, `white-space: pre-line` | Đúng. | `global.css:436-440`, `san-pham/[slug].astro:162` |
| 5 | Snapshot sắp theo `sort_order ASC, updated_at DESC` | Đúng. Vì vậy nhãn "Mới nhất" trên UI là sai nghĩa **⚠** (xem mục 8.1, quyết định #6). | `worker/src/publish.ts:93`, `storefront/src/pages/index.astro:23` |
| 6 | Giá dẫn xuất tính lúc build | Đúng. `computeProduct()` tính `displayMinPrice`, `maxDiscountPct`, `effectiveOutOfStock`. Trạng thái product `out_of_stock` thắng biến thể. | `storefront/src/lib/catalog.ts:92-123` |
| 7 | Nguyên nhân lỗi empty state | Đúng. `.product-card { display: flex }` (dòng 156) ghi đè thuộc tính `hidden` vì file không có `[hidden] { display: none !important }`. JS đặt `el.hidden` cho card. | `global.css:155-157`, `index.astro:97-100` |
| 8 | Env bắt buộc, fail-closed | Đúng. `WORKER_API_URL` và `BUILD_API_KEY` ném lỗi trong `catalog.ts:146-150`. `SITE_URL` ném lỗi trong `BaseLayout.astro:25-27`. `astro.config.mjs` đọc `SITE_URL` qua `loadEnv`. | các file tương ứng |
| 9 | Snapshot `< 2 MB`, cooldown publish 30 giây | Đúng. `MAX_SNAPSHOT_BYTES = 2 MB`, `PUBLISH_COOLDOWN_MS = 30_000`. | `worker/src/publish.ts:13-14` |
| 10 | TypeScript `~5.9.3`, Astro `^7.5.2` | Đúng. | `package.json`, `storefront/package.json` |
| 11 | `site.config.ts` hiện chỉ có `name, description, logo, favicon, defaultOgImage, locale` | Đúng. Tên hiện tại là `Cửa Hàng Sản Phẩm`, không phải `[Tên thương hiệu]` như bản nháp ghi. | `storefront/src/site.config.ts:7-14` |
| 12 | Meta viewport thiếu `viewport-fit=cover` | Đúng. Đang là `width=device-width, initial-scale=1.0`. | `BaseLayout.astro:41` |
| 13 | Chữ đang dùng `--muted` (bản nháp: `--muted` = `#858178`) | **Vị trí đúng, giá trị sai.** Có 6 selector dùng `var(--muted)` làm màu chữ: `.empty-state` (238), `.breadcrumb` (247), `.price-original` (332), `.variant-label` (353), `.specs-table th` (431), `.site-footer` (457). Giá trị hiện tại trong file là `#6b7280`, tương phản `4.83:1` trên trắng (đạt AA cho chữ). `#858178` là giá trị token **mới** của bản nháp, chỉ `3.69:1` trên nền `--bg` nên không đạt chữ. Kết luận giữ nguyên: mọi chữ chuyển sang `--muted-text`. | `global.css`; tính tương phản |
| 14 | Header có link neo `#khong-gian`, `#san-pham`, `#cau-chuyen` | **⚠ Sai với hiện trạng.** Header hiện chỉ có logo và ô tìm kiếm. Không có nav, announcement bar, hay footer thông tin liên hệ. Đây là phần thiết kế mới. | `BaseLayout.astro:58-78` |
| 15 | Filter có chips + lọc giá + sort | **⚠ Thiếu một phần.** Hiện chỉ có chips danh mục và select sort với 3 option. Lọc theo khoảng giá và Không gian sống là tính năng mới. | `index.astro:10-26` |
| 16 | Thẻ sản phẩm `aspect-ratio 4/3 hoặc 1/1` | **⚠ Hiện là `1/1`.** Quyết định chốt `1/1` (quyết định #7). | `global.css:172-177` |
| 17 | Trang chi tiết đã có `onerror`, sticky CTA | **⚠ Chưa có.** `main-image` và `ProductCard` không có `onerror`. Không có thanh CTA đáy. Chỉ có `ShareButton`. | `ProductCard.astro:13`, `san-pham/[slug].astro:59-68,139` |
| 18 | Chưa có `hero-living-room.jpg` | Đúng. `storefront/public/` chỉ có `favicon.svg` và `placeholder-product.svg`. | liệt kê thư mục |
| 19 | Danh sách màu hard-code | Đúng và còn nhiều hơn bản nháp. Xem bảng 4.3. | `global.css` |
| 20 | Xung đột với `engineering-hardening` | **Một phần đã merge.** Commit `0c436dc` (thuộc attribute ảnh, Task 7 của plan) và `eba98bc` (env, sitemap, robots) đã nằm trong `main`. Các thuộc tính `width`, `height`, `fetchpriority`, `decoding` đã có trên `ProductCard.astro:13` và `san-pham/[slug].astro:66,81`. Chưa rõ phần còn lại của plan (88 checkbox đều chưa đánh dấu, không đáng tin làm bằng chứng). Xem mục 8.3. | `git log -S fetchpriority`, `ProductCard.astro:13`, `san-pham/[slug].astro:66,81`, plan |
| 21 | Favicon và placeholder dùng bảng màu cũ | Đúng. `favicon.svg` có fill `#ee4d2d`. `placeholder-product.svg` dùng slate `#f1f5f9`, `#cbd5e1`, `#94a3b8`, `#64748b`. | `storefront/public/*.svg` |
| 22 | `defaultOgImage` là ảnh SVG | **⚠ Cần đổi.** Theo quy ước og:image phổ biến (kiến thức nền, chưa kiểm chứng trên Zalo), og:image nên là ảnh raster (JPG/PNG). Thiết kế mới đổi sang JPG (quyết định #13). | `site.config.ts:12`, `BaseLayout.astro:31-34` |
| 23 | `DECISIONS.md` N1–N8 là ràng buộc | Đúng. Thiết kế này tuân thủ N1 (branding trong `site.config.ts`, ảnh trong `public/`), N2 (giá tính lúc build), N7 (placeholder SVG nội bộ), N8 (render plain text). N6 được xử lý riêng ở quyết định #12. | `DECISIONS.md` |

**Bằng chứng về ảnh hero** (đã đọc trực tiếp từ máy client):
- File nguồn: `C:\Users\dev\AppData\Local\Temp\claude\3b3bb49115a16ff9\babae54a-905f-4d0a-8615-7183550b1372\images\1.png`
- Kích thước thực tế: **1280 × 720 px** (đọc từ IHDR), dung lượng **1.414.209 byte** (~1,4 MB), định dạng PNG.
- Nội dung đã xác nhận bằng mắt: phòng khách với sofa nhung màu nâu, lò sưởi đá cẩm thạch trắng vân đen, hai cửa sổ khung gỗ, bàn cà phê gỗ đen, ghế bọc hoa, không có người.

---

## 3. Giả định (Assumptions)

- **A1.** Catalog quy mô nhỏ (`< 50` sản phẩm). Render toàn bộ lưới trên `/` cùng `/catalog.json` cho lọc phía client, giữ tốc độ và HTML nhẹ (giữ từ bản gốc).
- **A2.** Tagline, `description`, `hero.eyebrow`, `hero.title`, `hero.subtitle`, `hero.ctaLabel` là placeholder trung tính. Chủ shop phải xác nhận trước khi go-live. Mục `brandStory` chưa có nội dung nên ẩn.
- **A3.** Ảnh phòng khách do người dùng cung cấp và họ có quyền sử dụng (xem câu hỏi mở Q2).
- **A4.** Dữ liệu minh họa trong demo chỉ để kiểm thử giao diện, không phải dữ liệu sản phẩm thật từ API.
- **A5.** Đổi giá hoặc trạng thái trong CMS chỉ lên website sau khi chủ shop bấm Xuất bản (Worker kích hoạt Cloudflare Pages Deploy Hook). Đây là hệ quả của SSG.
- **A6.** Ảnh hero được chuyển từ PNG sang JPEG để giảm dung lượng (chất lượng ~82, progressive). **Không** resize lên và **không** upscale. Đây là quyết định của tôi, có thể đổi nếu chủ shop muốn giữ PNG.
- **A7.** Trình duyệt trong Zalo in-app thường không có `navigator.share`, nên Chia sẻ rơi về clipboard. Đây là giả định chưa kiểm chứng trên thiết bị thật (xem checklist mục 9).
- **A8.** Không có Admin UI để sửa thông tin shop (theo N1). Mọi thay đổi `site.config.ts` đi qua deploy lại Pages.
- **A9.** Thẻ sản phẩm và gallery dùng tỷ lệ `1:1`. Ảnh gốc không vuông sẽ được `object-fit: cover`.

---

## 4. Design System & Bảng màu (đã hiệu chỉnh WCAG 2.1 AA)

### 4.1. CSS Custom Properties (`storefront/src/styles/global.css`)

Tỷ lệ tương phản dưới đây được tính bằng công thức WCAG 2.1 trong Node.js (chạy inline, không lưu vào repo, không thêm dependency). Ngưỡng cho chữ thường là 4.5:1, cho thành phần UI là 3:1.

| Token | Mã màu | Vai trò | Tương phản đã kiểm chứng |
|---|---|---|---|
| `--bg` | `#FAF9F6` | Nền trang chính | — |
| `--surface` | `#FFFFFF` | Nền thẻ sản phẩm, control, bề mặt nổi | — |
| `--secondary` | `#E9E3D8` | Nền phụ (hero fallback, box thông số, badge, variant đang chọn) | — |
| `--border` | `#E5E1D9` | Đường phân cách, viền mảnh trang trí | — |
| `--primary` | `#292820` | Nút CTA chính, tiêu đề, giá | `14.06:1` trên `--bg` (PASS) |
| `--on-primary` | `#FFFFFF` | Chữ đặt trên nền `--primary` | `14.80:1` trên `--primary` (PASS) |
| `--text` | `#333333` | Nội dung chính | `12.00:1` trên `--bg`, `9.89:1` trên `--secondary` (PASS) |
| `--accent` | `#A47B52` | Điểm nhấn gỗ, **chỉ** trang trí, icon, viền nhấn | `3.60:1` trên `--bg`. **Không dùng cho chữ.** (FAIL chữ) |
| `--accent-text` | `#7A5634` | Điểm nhấn gỗ cho chữ nhỏ, link hover | `6.22:1` trên `--bg`, `6.55:1` trên `--surface` (PASS) |
| `--accent-text-alt` | `#6E4C2C` | Điểm nhấn gỗ cho chữ trên `--secondary` | `6.02:1` trên `--secondary` (PASS) |
| `--muted` | `#858178` | **Chỉ viền control** (ô tìm kiếm, chip, nút biến thể) để nhận diện là nút. Không dùng làm màu chữ. | `3.69:1` trên `--bg` (đạt ngưỡng 3:1 cho thành phần UI, không đạt chữ) |
| `--muted-text` | `#635F57` | Thông tin phụ: breadcrumb, nhãn, chú thích, giá gốc, footer, th specs | `6.03:1` trên `--bg`, `6.35:1` trên `--surface`, `4.98:1` trên `--secondary` (PASS) |
| `--muted-text-alt` | `#59554E` | Thông tin phụ trên `--secondary` | `5.80:1` trên `--secondary` (PASS) |

Lưu ý về giá: bản cũ dùng `--brand` (`#ee4d2d`) cho giá, tương phản `3.66:1` trên trắng. Giá mới dùng `--primary` với weight 600, đạt AA.

### 4.2. Quy tắc nền tảng (đặt đầu `global.css`)

Thứ tự bắt buộc trong file:

1. `[hidden] { display: none !important; }`. Đây là fix gốc cho lỗi empty state (mục 2, dòng 7). Phải đứng trước mọi rule có `display` để không bị ghi đè.
2. `:root { ...tokens... }`
3. `*`, `body`, và phần còn lại.

### 4.3. Bảng map màu hard-code sang token

Mọi màu hard-code trong `global.css` hiện tại phải được thay bằng token. Không được để hex lẻ ngoài bảng `:root`.

| Giá trị cũ | Vị trí hiện tại (`global.css`) | Token mới |
|---|---|---|
| `--brand: #ee4d2d` | header nền (33), chip active (122-123), card-price (231), price-current (326), price-badge nền (338), variant active viền/chữ (375-376), share-btn viền/chữ (389-390), thumb active viền (298), breadcrumb hover (252) | Header: `--surface` nền, `--primary` chữ, viền dưới `--border`. Chip active, price-badge, nút chính: `--primary` nền, `--on-primary` chữ. Giá: `--primary`. Hover/active nhỏ: `--accent-text`. Viền active thumb: `--primary`. |
| `--brand-dark: #d73211` | badge giảm giá chữ (191) | Bỏ token. Xem `.badge-discount` bên dưới. |
| `#ffe97a` | `.badge-discount` nền (190) | `--primary` nền, `--on-primary` chữ (14.80:1). Badge giảm giá luôn là khối đặc để đọc được trên ảnh. |
| `#d73211` | `.badge-discount` chữ (191) | Xem dòng trên. |
| `#f1f5f9` | `.card-media` nền (175), `.main-image` nền (277) | `--secondary` |
| `#fafafa` | `.price-box` nền (315), `.specs-table th` nền (433) | `--bg` |
| `#fff5f3` | `.variant-btn.active` nền (377), `.share-btn:hover` (400) | `--secondary` |
| `#111827` | `--text` (7), `.toast` nền (447), `.badge-oos` nền `rgba(17,24,39,.8)` (202) | `--text` → `--text: #333333`. Toast: `--primary` nền, `--on-primary` chữ. Badge hết hàng: `rgba(41,40,32,0.88)` nền, `--on-primary` chữ. |
| `#fff` | chip nền (112), chip active chữ (124), sort-select nền (133), variant-btn nền (364), share-btn nền (391), badge-oos chữ (203), site-header chữ (34), price-badge chữ (339) | Nền control: `--surface`. Chữ trên nền tối: `--on-primary`. |
| `--muted: #6b7280` (bản cũ) | `.empty-state` (238), `.breadcrumb` (247), `.price-original` (332), `.variant-label` (353), `.specs-table th` (431), `.site-footer` (457) | Chữ: `--muted-text`. Viền control: `--muted`. |
| `--bg: #f5f5f5`, `--border: #e5e7eb` | `:root` (4, 6) | `--bg: #FAF9F6`, `--border: #E5E1D9` |
| `rgba(0,0,0,0.08)`, `rgba(0,0,0,0.08)` shadow | `.site-header` (35), `.product-card:hover` (169) | `rgba(41,40,32,0.08)` (bóng ấm, cùng tông `--primary`) |

Quy định áp dụng khi triển khai:

- Badge giảm giá: nền `--primary`, chữ `--on-primary`. Đây là lựa chọn ưu tiên độ tương phản (tương ứng với gợi ý "nền `--primary`" trong review).
- Viền control (ô tìm kiếm, chip, nút biến thể, select) dùng `--muted` (`3.69:1`). Viền 3:1 đủ để nhận diện thành phần UI theo WCAG 1.4.11. Không dùng `--muted` cho chữ hoặc icon có nghĩa.
- Biến thể đã chọn: viền `--primary`, nền `--secondary`, chữ `--primary` weight 600.

### 4.4. Typography & Spacing

- **Font stack (zero dependency):**
  - Tiêu đề (`--font-serif`): `Georgia, 'Times New Roman', 'Noto Serif', serif`. Kiểm tra hiển thị dấu tiếng Việt trên Android, iOS và Windows.
  - Nội dung và giá (`--font-sans`): `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`.
- **Cỡ chữ (quy định mới):**

| Thành phần | Mobile (`< 768px`) | Desktop (`≥ 768px`) |
|---|---|---|
| Body và mô tả sản phẩm | 16px, line-height 1.65 | 16px, line-height 1.65 |
| H1 hero trang chủ | 28px | 40px |
| H1 tên sản phẩm (trang chi tiết) | 22px | 28px |
| H2 section | 22px | 22px |
| Tên thẻ sản phẩm | 15px, tối đa 2 dòng | 15px |
| Nhãn, breadcrumb, chú thích | 14px | 14px |
| Giá hiện tại (chi tiết) | 24px | 26px |

Bản cũ dùng mô tả 14px và nhãn 13px. Đây là nguyên nhân các chữ bị nhỏ trên mobile.

- **Line-height:** `>= 1.5` cho nội dung, `>= 1.25` cho tiêu đề để không cắt dấu tiếng Việt chồng (`ắ`, `ề`, `ữ`, `ợ`).
- **Giá tiền:** `font-variant-numeric: tabular-nums; font-weight: 600; color: var(--primary)`. Không dùng màu nhấn cho giá.
- **Touch target:** chip, nút biến thể và nút CTA có `min-height: 44px` trên mobile.

### 4.5. Ảnh, favicon và placeholder

- **Placeholder SVG** (`storefront/public/placeholder-product.svg`): đổi sang bảng gỗ.
  - Nền `#E9E3D8` (`--secondary`).
  - Khung và biểu tượng dùng `#D8CDBA` và `#A47B52`.
  - Chữ "Chưa có ảnh sản phẩm": `#59554E` (`5.80:1` trên `#E9E3D8`).
  - Không dùng slate `#64748b` như hiện tại.
- **Favicon** (`storefront/public/favicon.svg`): đổi nền từ `#ee4d2d` sang `#292820`, giữ glyph trắng. Đây là thay đổi nhỏ, không có trong review gốc, được thêm để bỏ hoàn toàn tông cam.
- **Ảnh hero** (`storefront/public/hero-living-room.jpg`): xem mục 6.1 và mục 5.5.
- **Ảnh placeholder bản cũ** (`storefront/public/placeholder-product.svg`): khung `#D8CDBA` trên nền `#E9E3D8` là hình trang trí, không phải thành phần cần đọc nên không áp WCAG 1.4.11. Chữ trên placeholder vẫn đạt 5.80:1.

---

## 5. Cấu trúc mở rộng `storefront/src/site.config.ts`

### 5.1. Nội dung đề xuất (đã điền thông tin kinh doanh)

```ts
export interface LivingSpaceConfig {
  id: string;
  title: string;
  subtitle: string;
  categorySlugs: string[];
  image?: string;
}

export interface ServiceCommitment {
  title: string;
  description: string;
}

/**
 * Cấu hình thương hiệu tĩnh (DECISIONS.md N1).
 * Sửa file này và deploy lại Pages để đổi thông tin hiển thị.
 * Mục để trống sẽ được ẩn, không có nội dung dự phòng.
 */
export const siteConfig = {
  name: 'Xưởng Gỗ Sơn Hải',
  tagline: 'Nội thất gỗ tự nhiên — Tối giản & bền vững', // placeholder: chủ shop xác nhận
  description: 'Trưng bày các sản phẩm nội thất gỗ với thông số rõ ràng và tư vấn trực tiếp.', // placeholder: chủ shop xác nhận
  logo: '/favicon.svg',
  favicon: '/favicon.svg',
  defaultOgImage: '/hero-living-room.jpg', // raster: Zalo và Facebook không đọc SVG
  locale: 'vi_VN',
  announcement: '', // để trống thì ẩn Announcement Bar
  contact: {
    hotlineDisplay: '0386 407 120',
    hotlineTel: '+84386407120',
    zaloUrl: 'https://zalo.me/0386407120',
    address: '', // để trống thì ẩn dòng địa chỉ ở footer
    hours: '', // để trống thì ẩn giờ mở cửa ở footer
  },
  hero: {
    eyebrow: 'Bộ sưu tập nội thất gỗ', // placeholder: chủ shop xác nhận
    title: 'Vẻ đẹp tĩnh lặng từ đường vân gỗ tự nhiên', // placeholder: chủ shop xác nhận
    subtitle: 'Thiết kế tối giản cho không gian sống ấm áp, tập trung vào tỷ lệ, vật liệu và độ hoàn thiện.', // placeholder
    ctaLabel: 'Khám phá sản phẩm', // placeholder
    image: '/hero-living-room.jpg',
    imageAlt: 'Phòng khách với sofa nhung, lò sưởi đá cẩm thạch và cửa sổ khung gỗ',
  },
  livingSpaces: [] as LivingSpaceConfig[], // để trống thì ẩn section và link nav
  brandStory: {
    title: 'Triết lý thiết kế',
    body: '', // để trống thì ẩn section
  },
  commitments: [] as ServiceCommitment[], // mảng rỗng thì ẩn section
} as const;
```

### 5.2. Quy tắc render có điều kiện

| Khối | Điều kiện hiển thị |
|---|---|
| Announcement Bar | `announcement !== ''` |
| Nút Gọi điện | `contact.hotlineTel !== ''` |
| Nút Zalo | `contact.zaloUrl !== ''` |
| Dòng địa chỉ, giờ mở cửa ở footer | từng dòng có giá trị |
| Section Không gian sống và link nav `#khong-gian` | `livingSpaces.length > 0` |
| Section Triết lý thiết kế và link nav `#cau-chuyen` | `brandStory.body !== ''` |
| Section Cam kết dịch vụ | `commitments.length > 0` |
| Ảnh hero | có `hero.image`. Nếu không có, nền `--secondary` |

Nguyên tắc: không bao giờ hiển thị thông tin liên hệ hay chính sách giả.

### 5.3. Cảnh báo placeholder khi build

Nếu `siteConfig.name` còn ký tự `[` (ví dụ `[Tên thương hiệu]`), `BaseLayout.astro` ghi `console.warn` trong lúc build để không lọt ra production. Đây là cảnh báo, không chặn build, vì chặn build có thể làm hỏng một lần publish khẩn. Cảnh báo sẽ lặp theo số trang. Chấp nhận được với quy mô hiện tại.

### 5.4. Quy tắc livingSpaces

- `categorySlugs` ánh xạ tới `categories[].slug` từ API.
- Slug không tồn tại hoặc không có sản phẩm: `console.warn` lúc build, bỏ slug đó, ẩn thẻ nếu sau lọc không còn sản phẩm nào.
- Bấm thẻ Không gian sống: gán tập `selectedCategoryIds` theo các slug của không gian đó (xem mục 6.1), bỏ chọn chip đơn, cuộn tới `#san-pham`.

### 5.5. Ảnh OG và favicon

- `defaultOgImage` đổi từ `placeholder-product.svg` sang `hero-living-room.jpg`. Theo quy ước og:image phổ biến (kiến thức nền, chưa kiểm chứng trên Zalo), og:image nên là ảnh raster. Ảnh 1280×720 (16:9) dùng được; khuyến nghị chuẩn 1200×630 (≈1.91:1) sẽ được cover-crop nhẹ. Không upscale.
- `og:image` của trang chi tiết vẫn dùng `product.coverUrl` như hiện tại. Nếu `coverUrl` là placeholder SVG thì Zalo có thể không hiển thị ảnh. Đây là giới hạn đã biết, ghi trong mục 7 (xử lý biên) và câu hỏi mở Q6.

---

## 6. Kiến trúc trang & Luồng dữ liệu

### 6.0. Quy tắc nền tảng chung

- `global.css` mở đầu bằng `[hidden] { display: none !important; }` (mục 4.2).
- `BaseLayout.astro`: meta viewport đổi thành `width=device-width, initial-scale=1.0, viewport-fit=cover`. Nếu thiếu `viewport-fit=cover`, `env(safe-area-inset-bottom)` của thanh CTA đáy không có tác dụng.
- Giữ nguyên các thuộc tính đã được kế hoạch hardening yêu cầu trên ảnh: `width`, `height`, `fetchpriority="high"` (ảnh chính), `decoding="async"`, `loading="lazy"` (thumbnail, thẻ). Xem mục 8.3.

### 6.1. Trang chủ & Khám phá danh mục (`/`)

1. **Announcement Bar:** chỉ render khi `siteConfig.announcement !== ''`.
2. **Header:** logo và tên `Xưởng Gỗ Sơn Hải`, liên kết neo tới các section có thật (`#khong-gian`, `#cau-chuyen` chỉ hiện khi section tương ứng render), ô tìm kiếm tiếng Việt không dấu (NFD, bỏ dấu, `đ → d`). Header sticky trên trang chủ.
3. **Hero:**
   - Ảnh `/hero-living-room.jpg` làm nền, có `alt` lấy từ `hero.imageAlt`.
   - Nếu không có ảnh, nền `--secondary` (fallback, quyết định #13 liên quan).
   - Tiêu đề H1: 28px mobile, 40px desktop. Nút cuộn mượt tới `#san-pham`.
   - **Yêu cầu ảnh:** ảnh hiện có 1280×720 px, nhỏ hơn 1600 px ngang. Ở màn hình retina (2x) ảnh sẽ mờ. Khuyến nghị: nếu chủ shop có bản gốc tối thiểu 1600 px ngang, thay vào. Thiết kế P0 vẫn dùng ảnh 1280 px, không upscale (xem câu hỏi Q3).
4. **Không gian sống (`#khong-gian`):** render từ `siteConfig.livingSpaces`, sau khi lọc theo `category.slug` có sản phẩm thật lúc build (mục 5.4). Bấm vào thẻ thì gán tập `selectedCategoryIds` khớp các slug của không gian đó, bỏ chọn chip đơn, cuộn tới `#san-pham`.
   - Đây là refactor script: `selectedCategory` (string) đổi thành `selectedCategoryIds` (Set). Chip đơn là trường hợp tập có một phần tử.
5. **Khu vực Sản phẩm (`#san-pham`):**
   - **Chips danh mục:** lấy từ `categories` API cộng chip `Tất cả`. Trên mobile (`< 768px`) chips nằm trên một hàng, cuộn ngang, không xuống dòng.
   - **Lọc giá:** `Tất cả`, `Dưới 3 triệu`, `3–10 triệu`, `10–20 triệu`, `Trên 20 triệu`, lọc theo `displayMinPrice`.
   - **Sắp xếp:** `Mặc định` (`sort_order` rồi `updated_at`), `Giá thấp → cao`, `Giá cao → thấp` (quyết định #6).
   - **Trên mobile (`< 768px`):** lọc giá và sắp xếp gom vào `<details>` "Lọc & sắp xếp" (quyết định #9). Trên desktop hiển thị ngang như hiện tại.
   - **Lưới sản phẩm:** 2 cột mobile, 3 cột từ `≥ 768px`, 4 cột từ `≥ 1024px`. Thẻ có ảnh tỷ lệ `1/1` (quyết định #7), `object-fit: cover`, `loading="lazy"`, `onerror` chuyển sang placeholder. Badge giảm giá, badge `Hết hàng`, tên (tối đa 2 dòng), giá `Giá từ {displayMinPrice}`.
   - **Empty state:** hiện khi `filtered.length === 0`. Có nút **"Xóa bộ lọc"** đưa chip về `Tất cả`, giá về `Tất cả`, sắp xếp về `Mặc định`, xóa ô tìm kiếm. Nhờ `[hidden]` ở đầu CSS, mọi `.product-card` bị ẩn đúng.
   - Lọc chỉ làm ở phía client, không đồng bộ lên URL (giữ quyết định N6).
6. **Câu chuyện thương hiệu (`#cau-chuyen`) và Cam kết dịch vụ:** render có điều kiện theo mục 5.2. Hiện chưa có nội dung nên sẽ ẩn.
7. **Footer:** tên thương hiệu, hotline và Zalo (khi có cấu hình), địa chỉ và giờ mở cửa (khi có). Không có địa chỉ hay giờ thì ẩn dòng đó, không để trống.

### 6.2. Trang chi tiết sản phẩm (`/san-pham/[slug]/`)

- **Breadcrumb:** `Trang chủ / <danh mục, bỏ qua nếu null> / <tên sản phẩm>`. Màu chữ `--muted-text`, không dùng `--muted`.
- **Header:** không sticky ở trang chi tiết (`.site-header { position: static }` khi body có class `page-product`). Trang này không có ô tìm kiếm (quyết định #8).
- **Gallery:** ảnh chính tỷ lệ `1/1`, dải thumbnail cuộn ngang. Chọn biến thể có `image_url` thì đổi ảnh chính và cập nhật trạng thái active của thumbnail. Nếu ảnh biến thể không nằm trong gallery, bỏ highlight thumbnail cũ. Ảnh lỗi chuyển sang `/placeholder-product.svg` qua `onerror` (một lần, không lặp).
- **Khối giá:** tên sản phẩm (22px mobile, 28px desktop), giá hiện tại (`--primary`, 600, 24px mobile / 26px desktop), giá gạch ngang (`--muted-text`), badge giảm giá (`--primary` nền, `--on-primary` chữ), badge `Hết hàng` khi `effectiveOutOfStock` hoặc biến thể đang chọn có `status === 'out_of_stock'`.
- **Chọn biến thể:** chỉ render khi `variants.length > 0`, sắp theo `sort_order`. Nút có `min-height: 44px` trên mobile, viền `--muted` để nhận diện là nút. Biến thể đang chọn: viền `--primary`, nền `--secondary`, chữ `--primary` đậm. Chọn biến thể sẽ cập nhật giá, badge, ảnh và dòng "Đang xem".
- **Biến thể hết hàng:** nhãn nút CTA đổi thành **"Hỏi khi có hàng"**, chỉ đổi chữ, không thay đổi hành vi (quyết định #10).
- **Thanh CTA:**
  - Nút **Gọi điện** (`tel:`), **Nhắn Zalo** (`zaloUrl`) và **Chia sẻ** (`ShareButton`).
  - Ẩn Gọi nếu `hotlineTel` trống. Ẩn Zalo nếu `zaloUrl` trống.
  - Dòng **"Đang xem: {tên biến thể} · {giá}"** nằm trên thanh CTA, để khách biết đang hỏi về biến thể nào (giữ quyết định #3, Gọi/Zalo/Chia sẻ, không thêm nút copy).
- **Mobile (`< 768px`):**
  - Ẩn nút Gọi và Zalo inline trong khối thông tin, tránh lặp với thanh đáy. Giữ Chia sẻ inline.
  - Thanh CTA đáy sticky: giá hiện tại, dòng "Đang xem", nút Gọi và Zalo. Dùng `padding-bottom: calc(12px + env(safe-area-inset-bottom))`.
  - Body có `padding-bottom: calc(84px + env(safe-area-inset-bottom))` để thanh đáy không che footer hoặc bảng thông số.
  - Toast chia sẻ hiện phía trên thanh đáy (`bottom: calc(84px + env(safe-area-inset-bottom))`), không đè thanh CTA.
- **Chia sẻ:** dùng `navigator.share` nếu có. Nếu không có (Zalo in-app thường không có), rơi về `navigator.clipboard`, sau đó về `execCommand('copy')`. Toast: "Đã sao chép liên kết" khi thành công, "Không thể sao chép liên kết" khi lỗi. Đây là giả định A7.
- **Thông số kỹ thuật (`specs`):** bảng render theo `sort_order` khi `specs.length > 0`. Nhãn `th` dùng `--muted-text`, nền `--bg`.
- **Mô tả sản phẩm:** plain text (`white-space: pre-line`, 16px, line-height 1.65).
- **Meta:** `og:image` dùng `product.coverUrl` như hiện tại (xem mục 5.5 và câu hỏi Q6).

### 6.3. Trang 404 (`404.astro`)

Đồng bộ bảng màu mới: nút "Quay về trang chủ" dùng `.btn-primary` (`--primary` nền, `--on-primary` chữ), không dùng `.share-btn` như bản cũ. Tiêu đề và nội dung dùng `--text` và `--muted-text`.

### 6.4. Sơ đồ file cần thay đổi trong `storefront/`

| File | Thay đổi |
|---|---|
| `storefront/src/site.config.ts` | Mở rộng schema theo mục 5.1, điền thông tin Xưởng Gỗ Sơn Hải |
| `storefront/src/styles/global.css` | Thay toàn bộ bảng màu (mục 4.3), thêm `[hidden]` ở đầu, typography (mục 4.4), thanh CTA đáy và safe area, grid và chips responsive |
| `storefront/src/layouts/BaseLayout.astro` | `viewport-fit=cover`, Announcement Bar có điều kiện, header tối giản, footer có điều kiện, cảnh báo placeholder (mục 5.3), class `page-product` cho trang chi tiết |
| `storefront/src/components/ProductCard.astro` | Tỷ lệ `1/1`, bố cục giá và badge theo bảng màu mới, `onerror` cho ảnh |
| `storefront/src/components/ShareButton.astro` | Giữ Web Share và clipboard. Đổi màu theo bảng mới. Toast đặt theo mục 6.2 |
| `storefront/src/pages/index.astro` | Hero, Không gian sống, lọc (chips, giá, sắp xếp, `<details>` trên mobile), empty state có "Xóa bộ lọc" |
| `storefront/src/pages/san-pham/[slug].astro` | Gallery `1/1`, chọn biến thể, dòng "Đang xem", thanh CTA đáy, ẩn Gọi/Zalo inline dưới 768px |
| `storefront/src/pages/404.astro` | Đồng bộ bảng màu và nút |
| `storefront/public/placeholder-product.svg` | Đổi sang bảng gỗ (mục 4.5) |
| `storefront/public/favicon.svg` | Nền `--primary` (quyết định #14) |
| `storefront/public/hero-living-room.jpg` | Ảnh hero, tạo từ `1.png` (mục 5.5 và 6.1). Không tạo ảnh mới |

**Không thay đổi:** `worker/**`, `storefront/src/lib/env.ts`, `storefront/src/lib/catalog.ts` (chỉ được thêm helper nhỏ nếu cần lọc `livingSpaces`), `storefront/astro.config.mjs`, `storefront/package.json` (không thêm dependency).

---

## 7. Xử lý trường hợp biên & lỗi

| Tình huống | Cách xử lý |
|---|---|
| `category.slug` trong `livingSpaces` không có trong API | `console.warn` lúc build, bỏ slug đó, ẩn thẻ nếu không còn sản phẩm |
| Sản phẩm có `category_id === null` | Vẫn hiện ở chế độ `Tất cả`, không tự gán danh mục. Breadcrumb bỏ qua phần danh mục |
| Sản phẩm không có ảnh | `coverUrl` là `PLACEHOLDER_IMAGE` (đã có trong `catalog.ts`) |
| Sản phẩm không có biến thể | Dùng `base_price` và `original_price`. Không render Variant Selector |
| Tất cả biến thể `out_of_stock` | `effectiveOutOfStock = true`, `displayMinPrice = min(variants.price)`, badge `Hết hàng`, CTA "Hỏi khi có hàng" |
| Product `status = 'out_of_stock'` nhưng có biến thể `active` | Product thắng: `effectiveOutOfStock = true` (khớp `catalog.ts`) |
| Biến thể đang chọn hết hàng | Badge `Hết hàng` trên khối giá, CTA "Hỏi khi có hàng" |
| Ảnh R2 lỗi hoặc 404 | `onerror` đặt `this.onerror=null` trước khi đổi `src` để tránh lặp vô hạn |
| `filtered.length === 0` | Nhờ `[hidden]`, mọi `.product-card` ẩn. `#empty-state` hiện, có nút "Xóa bộ lọc" |
| Chưa có hotline hoặc Zalo | Ẩn đúng nút đó, không hiển thị số hay link giả |
| Chưa có địa chỉ, giờ, câu chuyện, cam kết | Ẩn section hoặc dòng đó (mục 5.2) |
| Tên thương hiệu còn `[` | `console.warn` lúc build (mục 5.3), không chặn build |
| Mô tả sản phẩm rỗng | Ẩn section "Mô tả sản phẩm" |
| Mở bằng Zalo in-app trên iOS hoặc Android | Có `viewport-fit=cover`, `env(safe-area-inset-bottom)`, body có padding đáy. Thanh CTA đáy không che footer |
| Trình duyệt không có `navigator.share` | Rơi về clipboard, toast (mục 6.2) |
| Link sản phẩm `hidden` | Không có trang tĩnh, rơi vào `/404`. Đây là hành vi SSG đã có, không đổi |
| `catalog.json` lỗi khi tải phía client | Giữ lưới SSR, không xóa (hành vi đang có trong `index.astro`) |
| Dữ liệu CMS đã đổi nhưng chưa publish | Storefront vẫn hiện dữ liệu cũ đến khi chủ shop bấm Xuất bản (A5) |
| Ảnh hero thiếu | Nền `--secondary`, không bị vỡ layout |

---

## 8. Nhật ký quyết định & kết quả review

### 8.1. Quyết định đã khóa

Các quyết định #1–#4 giữ từ bản nháp. Các quyết định #5 trở đi được thêm vào khi xử lý vòng review.

| # | Quyết định | Phương án khác đã cân nhắc | Lý do chọn |
|---|---|---|---|
| #1 | Giữ Astro SSG tĩnh, không giỏ hàng, thanh toán, hay API mới | Giỏ hàng `localStorage`, backend e-commerce đầy đủ | YAGNI, tận dụng hạ tầng Cloudflare hiện có |
| #2 | API `/api/build/catalog` là nguồn dữ liệu chính, `site.config.ts` là lớp biên tập | Tự động 100% từ API | Trình bày thương hiệu gỗ mà không sửa DB hay Admin |
| #3 | CTA tối giản: Gọi điện, Zalo, Chia sẻ | Nút copy biến thể, danh sách quan tâm `localStorage` | Giữ đúng tinh thần tối giản đã chốt |
| #4 | Phương án A: Pure YAGNI (vanilla CSS, không route `/danh-muc/[slug]/`, không tự lọc `specs`) | Phương án B (route SEO, lọc `specs`), Phương án C (Tailwind, refactor lớn) | Không thêm dependency, triển khai nhanh, ít bảo trì |
| #5 | Tách hai vai trò của màu xám: `--muted` chỉ cho viền control, `--muted-text` cho chữ | Giữ một token xám cho cả hai | `#858178` không đạt chữ (3.69:1). `--muted-text` đạt 6.03:1 trên nền chính |
| #6 | Nhãn sắp xếp "Mới nhất" đổi thành "Mặc định" | Thêm sort theo `updated_at` như một lựa chọn riêng | Thứ tự thực tế là `sort_order` rồi `updated_at`, nên "Mặc định" đúng nghĩa. Thêm sort key là thừa với quy mô `< 50` sản phẩm (YAGNI) |
| #7 | Thẻ sản phẩm và ảnh gallery đều `1/1` | `4/3` cho thẻ | Đồng nhất với gallery (hiện đã `aspect-ratio: 1`). Ảnh sản phẩm nội thất thường gần vuông. Bản nháp để ngỏ "4/3 hoặc 1/1" nên chốt tại đây |
| #8 | Trang chi tiết: header không sticky. Dưới 768px ẩn nút Gọi và Zalo inline, chỉ giữ thanh CTA đáy | Giữ header sticky, lặp nút | Tránh chồng hai khu vực hành động trên màn hình nhỏ, giữ không gian đọc |
| #9 | Mobile: chips cuộn ngang một hàng. Lọc giá và sắp xếp gom vào `<details>` | Gộp thành một `<select>` duy nhất | `<details>` không cần JS, giữ hai bộ lọc tách bạch để người dùng hiểu |
| #10 | Biến thể hết hàng: CTA đổi thành "Hỏi khi có hàng" | Ẩn CTA hoặc vô hiệu hóa | Khách vẫn có thể hỏi. Chỉ đổi chữ, không đổi hành vi |
| #11 | Dòng "Đang xem: {biến thể} · {giá}" trên thanh CTA | Thêm nút copy thông tin biến thể (bị loại theo #3) | Gọi và Zalo không mang theo ngữ cảnh biến thể, dòng này khắc phục điều đó mà không thêm hành động |
| #11b | `history.replaceState` với hash `#variant-id` **không làm** trong P0 | Làm ngay | YAGNI. Chỉ là tùy chọn trong review. Đưa vào câu hỏi Q5 để chủ shop quyết |
| #12 | N6 giữ nguyên: lọc và tìm kiếm không đồng bộ lên URL | Đồng bộ query string | Giữ quyết định N6 đã có. Liên kết chia sẻ chỉ mang từng sản phẩm |
| #13 | `defaultOgImage` và fallback hero dùng ảnh raster, không dùng SVG | Giữ SVG | Quy ước og:image nên là raster (kiến thức nền, chưa kiểm chứng trên Zalo) |
| #14 | Favicon đổi nền sang `--primary` | Giữ `#ee4d2d` | Bỏ hoàn toàn tông cam. Đây là thay đổi nhỏ, tự thêm ngoài review |
| #15 | Badge giảm giá: nền `--primary`, chữ `--on-primary` | Nền `#ffe97a` và chữ `--accent-text` | Tương phản 14.80:1. Khối đặc đọc được trên mọi ảnh |
| #16 | Toast chia sẻ: trên mobile đặt phía trên thanh CTA đáy | Giữ `bottom: 20px` | Toast bị thanh CTA đè lên |
| #17 | Cảnh báo `[` trong tên thương hiệu là `console.warn`, không chặn build | Chặn build (`throw`) | Một lần publish khẩn không nên thất bại vì một chuỗi placeholder |
| #18 | Ảnh hero chuyển PNG sang JPEG (chất lượng ~82, progressive), không resize, không upscale | Giữ PNG | PNG 1,4 MB làm chậm trang chủ trên mạng di động. JPEG nhỏ hơn đáng kể. Chưa đo kích thước sau nén |

### 8.2. Kết quả review đã xử lý

Đây là các phản biện từ vòng review của bản nháp, và cách spec này xử lý từng mục.

| Mức | Vấn đề | Xử lý |
|---|---|---|
| Cao | Bảng token: `--muted` dùng làm màu chữ, map màu hard-code | Đã xử lý ở mục 4.1 và 4.3, liệt kê đủ 6 selector chữ và các màu hard-code. **Điều chỉnh:** `global.css` hiện có `--muted: #6b7280` (đạt AA trên trắng, 4.83:1), không phải `#858178`. Lý do đổi sang `--muted-text` vẫn đúng vì token mới của bản nháp không đạt |
| Cao | `viewport-fit=cover` thiếu | Đã xử lý ở mục 6.0 |
| Cao | Biến thể không đi theo Gọi, Zalo, Chia sẻ | Dòng "Đang xem" đã xử lý (#11). `replaceState` để là câu hỏi Q5 (#11b) |
| Cao | Mobile chi tiết: header sticky và nút lặp | Đã xử lý (#8, mục 6.2) |
| TB | Nút biến thể 44px, viền control `--muted`, toast đè thanh CTA | Đã xử lý (mục 6.2, #16) |
| TB | Filter bar trên 375px | Đã xử lý (#9, mục 6.1) |
| TB | Biến thể hết hàng: đổi nhãn CTA | Đã xử lý (#10) |
| TB | Placeholder SVG đổi bảng gỗ | Đã xử lý (mục 4.5, `placeholder-product.svg`) |
| TB | Quy định cỡ chữ | Đã xử lý (mục 4.4). Mô tả 16px, H1 hero 40px desktop và 28px mobile, H2 22px |
| TB | Tỷ lệ thẻ `1/1` | Đã xử lý (#7) |
| TB | Giá dùng `--primary` weight 600 | Đã xử lý (mục 4.4) |
| TB | Fallback hero khi chưa có ảnh | Đã xử lý (mục 5.2, 6.1) |
| TB | Tên placeholder `[Tên thương hiệu]` ra production | Đã xử lý bằng cảnh báo lúc build (mục 5.3, #17). **Lưu ý:** bản đã điền tên thật nên rủi ro này giảm đáng kể |
| TB | Xung đột với `engineering-hardening` | Đã xử lý ở mục 8.3 |
| Thấp | Nhãn "Mới nhất" không đúng logic | Đã xử lý (#6) |
| Thấp | Nút "Xóa bộ lọc" ở empty state | Đã xử lý ở mục 6.1 và checklist mục 9 |
| Thấp | `selectedCategory` đổi thành `selectedCategoryIds` | Ghi rõ là refactor script (mục 6.1) |
| Thấp | Chia sẻ trong Zalo in-app không có `navigator.share` | Đã xử lý, fallback clipboard và toast (mục 6.2, A7) |
| Đã xác minh | Nguyên nhân bug empty state | Giữ fix `[hidden] { display: none !important; }` ở đầu `global.css` (mục 4.2) |

### 8.3. Xung đột với kế hoạch `engineering-hardening`

**Sự thật đã kiểm chứng:**
- Commit `d60a67e` thêm spec và plan `engineering-hardening`.
- Commit `eba98bc` đã đưa vào `main`: `storefront/src/lib/env.ts`, sitemap, robots. `BaseLayout.astro:24` đã gọi `getSiteUrl()`.
- Commit `0c436dc` (`feat(storefront): image dimension attributes`) đã đưa vào `main` phần thuộc tính ảnh của plan (Task 7): `width`/`height`/`decoding` trên `ProductCard.astro:13`, `width="840"`/`fetchpriority="high"` trên ảnh chính và `width="64"` trên thumbnail của `san-pham/[slug].astro`.
- Plan không có checkbox nào được đánh dấu (0/88). Không thể dựa vào checkbox để suy ra trạng thái, nên phần còn lại của plan cần đối chiếu với `git log` trước khi merge redesign.

**Quyết định (thứ tự merge):**
1. Redesign viết lại gần như toàn bộ `ProductCard.astro` và `san-pham/[slug].astro`. Các thuộc tính ảnh đã có trên `main` (`0c436dc`) phải được giữ nguyên trong bản redesign. Đây là ràng buộc cho người triển khai.
2. Rủi ro nếu bỏ sót: thuộc tính kích thước ảnh biến mất âm thầm (ảnh gây layout shift, mất `fetchpriority`). Test `grep` trong Task 10 của plan sẽ bắt được điều này nếu chạy lại build, nên checklist mục 9 có dòng `grep` tương ứng.
3. Phần còn lại của plan `engineering-hardening` (ngoài Task 7 đã có trên `main`) chưa được đối chiếu đầy đủ trong spec này. Trước khi merge redesign, cần kiểm tra từng file trong plan với `git log`, hoặc chạy hardening trước rồi rebase.
4. Nhánh `feat/wood-furniture-redesign` tạo từ `main` `0398961`, nên đã bao gồm `0c436dc` và `eba98bc`. Trước khi merge, cần rebase hoặc kiểm tra lại nếu có commit hardening mới.

### 8.4. Trạng thái phê duyệt

- Bản nháp gốc ghi `APPROVED` dựa trên các vai trò **mô phỏng** (Constraint Guardian, User Advocate, Integrator). Các vai trò này không phải đồng thuận độc lập và không phải phê duyệt của chủ shop. Bản 1.1 đặt lại trạng thái thành **Chờ duyệt**.
- **Chưa thực hiện builder check** (subagent đọc spec như người xây dựng độc lập, theo quy trình brainstorming). Đây là khoảng trống cần ghi rõ. Nên chạy trước khi giao cho người xây dựng hoặc tiến tới `writing-plans`.

---

## 9. Checklist kiểm thử khi triển khai

**Build và dữ liệu**
- [ ] `npm run build` trong `storefront/` chạy sạch khi đủ 3 biến môi trường (`WORKER_API_URL`, `BUILD_API_KEY`, `SITE_URL`).
- [ ] Thiếu một trong 3 biến thì build fail (đúng hành vi fail-closed).
- [ ] Build không có cảnh báo `[` trong `siteConfig.name` (tên đã là `Xưởng Gỗ Sơn Hải`).
- [ ] `catalog.json` tải được, không có sản phẩm `hidden`.
- [ ] `grep` HTML build xác nhận `width`, `height`, `fetchpriority` còn trên ảnh chính và thumbnail (mục 8.3).

**Lọc và tìm kiếm**
- [ ] Gõ `ban an` (không dấu) và `zzzzz`: với `zzzzz`, `#empty-state` hiện đúng và **0** `.product-card` hiển thị trong DOM.
- [ ] Nút "Xóa bộ lọc" đưa chip, giá, sắp xếp và ô tìm kiếm về mặc định.
- [ ] Bấm thẻ Không gian sống chỉ lọc đúng `categorySlugs`. Bấm `Tất cả` reset sạch.
- [ ] Nhãn sắp xếp là "Mặc định", không còn "Mới nhất".

**Trang chi tiết**
- [ ] Chọn biến thể cập nhật đúng giá, badge giảm giá, badge `Hết hàng`, ảnh chính và dòng "Đang xem".
- [ ] Biến thể hết hàng: CTA là "Hỏi khi có hàng".
- [ ] Ảnh lỗi (URL 404): chuyển sang placeholder một lần, không lặp.
- [ ] Trang không có biến thể, không có ảnh, không có mô tả: không lỗi, section đúng.

**Liên hệ và chia sẻ**
- [ ] Gọi điện dùng `tel:+84386407120`, hiển thị `0386 407 120`.
- [ ] Zalo mở `https://zalo.me/0386407120`.
- [ ] Chia sẻ: có `navigator.share` thì dùng; không có thì copy và hiện toast đúng.

**Responsive và thiết bị**
- [ ] Mobile 375px: không tràn ngang, chips cuộn ngang một hàng, `<details>` lọc hoạt động.
- [ ] Mobile 375px: thanh CTA đáy không che footer hay bảng thông số. Toast không đè thanh CTA.
- [ ] Nút biến thể và chips có vùng chạm tối thiểu 44px trên mobile.
- [ ] Header không sticky trên trang chi tiết. Nút Gọi và Zalo inline ẩn dưới 768px.
- [ ] Safari iOS và Zalo in-app (Android và iOS): thanh CTA đáy đúng vị trí nhờ `env(safe-area-inset-bottom)`.
- [ ] Kiểm tra tương phản bằng công cụ hoặc script trên các cặp đã liệt kê ở mục 4.1, không chỉ dựa vào bảng.

**Hình ảnh**
- [ ] Ảnh hero hiển thị đúng, `alt` đúng, không vỡ khi không có ảnh (fallback `--secondary`).
- [ ] `og:image` của trang chủ là `hero-living-room.jpg`. Kiểm tra bằng công cụ debug của Facebook hoặc tương đương, và ghi nhận kết quả với Zalo nếu có thể.
- [ ] Favicon hiển thị đúng nền `--primary`.

---

## 10. Câu hỏi mở (cần chủ shop trả lời trước khi go-live)

- **Q1.** Tagline, mô tả, `hero.eyebrow`, `hero.title`, `hero.subtitle`, `hero.ctaLabel` là placeholder trung tính. Chủ shop có muốn dùng câu khác không? (Spec giữ nguyên, ghi rõ là placeholder.)
- **Q2.** Ảnh phòng khách (`1.png`): chủ shop có quyền sử dụng ảnh này không? Đây là ảnh minh họa phong cách, hay là ảnh của một công trình thật cần ghi nguồn?
- **Q3.** Ảnh hero hiện 1280×720 px, dưới ngưỡng 1600 px ngang. Có bản gốc độ phân giải cao hơn không? Nếu có, thay vào; nếu không, chấp nhận 1280 px cho P0.
- **Q4.** Nội dung cho các mục hiện để trống: địa chỉ, giờ mở cửa, câu chuyện thương hiệu, cam kết dịch vụ. Chủ shop muốn bổ sung khi nào? Hiện các mục này bị ẩn hoàn toàn.
- **Q5.** Có muốn `history.replaceState` với hash `#variant-id` để link chia sẻ mở đúng biến thể không? Bản nháp để tùy chọn, spec này không làm trong P0 (quyết định #11b). Nếu muốn, làm ở P1.
- **Q6.** Trang chi tiết dùng `product.coverUrl` làm `og:image`. Khi sản phẩm chưa có ảnh, `og:image` là SVG placeholder và Zalo có thể không hiển thị. Chủ shop có muốn một ảnh raster mặc định cho trường hợp này không?
- **Q7.** Quyết định #14 (đổi favicon sang nền `--primary`) là thay đổi tự thêm. Chủ shop có muốn giữ logo cũ không?

---

## 11. Ghi chú về nguồn bằng chứng

- Mọi khẳng định "Đúng" trong mục 2 đã được đối chiếu với mã nguồn tại commit `0398961`, bằng cách đọc file và tìm kiếm chuỗi.
- Tỷ lệ tương phản đã được tính bằng công thức WCAG 2.1 trong Node.js (chạy inline, không lưu vào repo). Lần chạy đầu bằng Python bị timeout và không có kết quả, nên các số trong mục 4.1 chỉ được coi là đã kiểm chứng sau lần chạy Node này.
- Kích thước ảnh hero (1280×720, 1.414.209 byte) đọc từ IHDR và kích thước file, không phải từ công cụ xem ảnh.
- Các điểm gọi là "kiến thức nền" (quy ước og:image, hành vi `navigator.share` trong Zalo in-app, vai trò của `<details>`) chưa được kiểm chứng trên thiết bị thật. Đây là lý do có mục checklist và giả định A7.
- Chưa chạy `npm run build` hay test. Đây là bước triển khai, không thuộc phạm vi spec.
