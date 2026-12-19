# Đặc tả thiết kế: Redesign Storefront Nội Thất Gỗ — Xưởng Gỗ Sơn Hải

**Phiên bản:** 1.2 (xử lý review vòng 2, đã đối chiếu mã nguồn)
**Trạng thái:** Chờ duyệt. Chủ shop cần xác nhận nội dung biên tập (tagline, hero, ảnh) trước khi go-live. Chưa có builder check độc lập (xem 8.4).
**Repo:** `static-shop-cms`, căn cứ `main` @ `0398961` (`v0.2.1`, Astro `^7.5.2`, SSG)
**Nhánh triển khai:** `feat/wood-furniture-redesign` (tách từ `0398961`, đã có commit spec `67e5898`)
**Ngày lập:** 20/12/2026 · **Cập nhật:** 20/12/2026 (v1.2)

> Ghi chú: bản nháp gốc ghi `APPROVED` dựa trên các vai trò mô phỏng (Constraint Guardian, User Advocate, Integrator). Đó không phải phê duyệt của chủ shop, nên trạng thái là *Chờ duyệt* từ v1.1 và v1.2 giữ nguyên.

---

## 1. Tóm tắt hiểu biết (Understanding Summary)

- **Sản phẩm:** Thiết kế lại giao diện storefront tĩnh của `static-shop-cms` cho **Xưởng Gỗ Sơn Hải**, phong cách *Modern Natural Furniture, Minimalist Luxury*. Thay thế giao diện mẫu màu cam (`--brand: #ee4d2d`) bằng bảng màu gỗ trung tính.
- **Mục tiêu:** Đặt ảnh sản phẩm và vân gỗ ở trung tâm. Dẫn khách tới liên hệ nhanh qua **Gọi điện / Zalo / Chia sẻ**.
- **Đối tượng:** Khách gia đình tại Việt Nam tìm hiểu mẫu, kích thước, chất liệu và giá trước khi liên hệ. Ưu tiên mobile, gồm cả trình duyệt trong Zalo.
- **Ràng buộc kiến trúc:** Giữ Astro SSG (`output: 'static'`, `trailingSlash: 'always'`) trên Cloudflare Pages. Không sửa `worker/`. Không đổi schema D1 hay `GET /api/build/catalog`. Không thêm npm dependency, không Tailwind. CSS thuần trong `storefront/src/styles/global.css`.
- **Phạm vi P0:** Design system có token đạt WCAG 2.1 AA cho chữ; trang chủ có lọc (chip danh mục, lọc giá, sắp xếp, tìm kiếm); trang chi tiết có thanh CTA một thành phần; fallback ảnh bằng bảng gỗ; og:image raster; sửa lỗi empty state do thiếu `[hidden]`; responsive.
- **Ngoài phạm vi (YAGNI):** giỏ hàng, thanh toán, phí vận chuyển hay lắp đặt, tài khoản người dùng, đánh giá, wishlist/localStorage, nút copy thông tin biến thể, route `/danh-muc/[slug]/` riêng, tự trích xuất bộ lọc từ `specs`, Tailwind, đồng bộ bộ lọc lên URL.
- **Thông tin kinh doanh đã cung cấp (dùng nguyên văn):**
  - `name`: `Xưởng Gỗ Sơn Hải`
  - `contact.hotlineDisplay`: `0386 407 120`
  - `contact.hotlineTel`: `+84386407120`
  - `contact.zaloUrl`: `https://zalo.me/0386407120`
- **Chưa có, để trống và ẩn:** địa chỉ, giờ mở cửa, câu chuyện thương hiệu, cam kết dịch vụ. Không bịa nội dung cho các mục này.
- **Ảnh hero là ảnh mood, không phải ảnh sản phẩm của shop.** Đây là rủi ro thẩm mĩ cần chủ shop xem lại (xem A3, Q2).

---

## 2. Sự thật kỹ thuật đã xác minh (`main` @ `0398961`, nhánh `feat/wood-furniture-redesign`)

Phương pháp: đọc mã nguồn và đối chiếu chuỗi bằng `sed`/`grep` trên nhánh. Số dòng là dòng hiện tại trong file. Chưa chạy `npm run build` hay test. Các mục **⚠** là chỗ bản nháp gốc sai hoặc thiếu so với mã hiện tại.

| # | Khẳng định | Kết quả | Bằng chứng |
|---|---|---|---|
| 1 | Không có npm workspaces; storefront là vanilla CSS, không có icon lib | Đúng. Root `package.json` không có `workspaces`. `storefront/package.json` chỉ có `astro`, `@astrojs/check`, `@astrojs/sitemap`, `typescript`, `vitest` | `package.json`, `storefront/package.json` |
| 2 | Status sản phẩm `active \| out_of_stock \| hidden`; `hidden` bị lọc khi publish | Đúng. Snapshot dùng `WHERE status != 'hidden'` | `worker/src/types.ts`, `worker/src/publish.ts:54,92` |
| 3 | Không có `in_stock` boolean | Đúng. Không có `in_stock` trong `worker/src` và `storefront/src` | tìm kiếm chuỗi |
| 4 | `description` là plain text, `white-space: pre-line` | Đúng | `global.css:436-440`, `san-pham/[slug].astro:162` |
| 5 | Snapshot sắp theo `sort_order ASC, updated_at DESC` | Đúng. ⚠ Nhãn "Mới nhất" sai nghĩa. Comparator thực tế sắp `sort_order` rồi `updated_at` (quyết định #6) | `worker/src/publish.ts:93`, `index.astro:23` |
| 6 | Giá dẫn xuất tính lúc build | Đúng. `computeProduct()` tính `displayMinPrice`, `maxDiscountPct`, `effectiveOutOfStock`. Product `out_of_stock` thắng biến thể | `storefront/src/lib/catalog.ts:92-123` |
| 7 | Nguyên nhân lỗi empty state | Đúng. `.product-card { display: flex }` (dòng 156) ghi đè `hidden` vì không có `[hidden] { display: none !important }` (grep: không có kết quả). JS đặt `el.hidden` cho card | `global.css:155-157`, `index.astro:97-100` |
| 8 | Env bắt buộc, fail-closed | Đúng. `WORKER_API_URL`, `BUILD_API_KEY` ném lỗi tại `catalog.ts:146-150`. `SITE_URL` ném lỗi tại `BaseLayout.astro:25-27` | các file tương ứng |
| 9 | Snapshot `< 2 MB`, cooldown publish 30 giây | Đúng | `worker/src/publish.ts:13-14` |
| 10 | TypeScript `~5.9.3`, Astro `^7.5.2` | Đúng | `package.json`, `storefront/package.json` |
| 11 | `site.config.ts` chỉ có `name, description, logo, favicon, defaultOgImage, locale` và dùng `as const` | Đúng. Tên hiện tại là `Cửa Hàng Sản Phẩm` (không phải `[Tên thương hiệu]`). ⚠ `as const` ở dòng 14 làm `contact.*` thành literal type (xem #19) | `storefront/src/site.config.ts:8,14` |
| 12 | Meta viewport thiếu `viewport-fit=cover` | Đúng | `BaseLayout.astro:41` |
| 13 | Chữ đang dùng `--muted` | **Vị trí đúng, giá trị sai.** Có 6 selector dùng `var(--muted)` làm màu chữ: `.empty-state` (238), `.breadcrumb` (247), `.price-original` (332), `.variant-label` (353), `.specs-table th` (431), `.site-footer` (457). Giá trị hiện tại là `#6b7280` (4.83:1 trên trắng, đạt AA). `#858178` là token **mới** của bản nháp, chỉ đạt 3.69:1 trên `--bg` nên không đạt chữ. Kết luận: mọi chữ chuyển sang `--muted-text` | `global.css:8` (`:root`), các selector nêu trên |
| 14 | Header có link neo `#khong-gian`, `#san-pham`, `#cau-chuyen` | ⚠ Sai với hiện trạng. Header chỉ có logo và ô tìm kiếm. Đây là phần thiết kế mới | `BaseLayout.astro:58-68` |
| 15 | Filter có chips + lọc giá + sort | ⚠ Chỉ có chips danh mục và select sort 3 option. Lọc theo giá và Không gian sống là tính năng mới | `index.astro:10-26` |
| 16 | Thẻ sản phẩm `aspect-ratio 4/3 hoặc 1/1` | ⚠ Hiện là `1/1`. Chốt `1/1` (quyết định #7) | `global.css:172-177` |
| 17 | Trang chi tiết có `onerror`, sticky CTA | ⚠ Chưa có. `ProductCard.astro:13` và ảnh chính `san-pham/[slug].astro` không có `onerror`. Không có thanh CTA đáy. Chỉ có `ShareButton` | `ProductCard.astro:13`, `san-pham/[slug].astro:59-68` |
| 18 | Chưa có `hero-living-room.jpg` | Đúng. `storefront/public/` chỉ có `favicon.svg` và `placeholder-product.svg` | liệt kê thư mục |
| 19 | Danh sách màu hard-code | Đúng và còn nhiều hơn bản nháp. Xem bảng 4.3 | `global.css` |
| 20 | Xung đột với `engineering-hardening` | ⚠ **Đã merge một phần.** `0c436dc`, `eba98bc`, `d60a67e` đều là tổ tiên của `main` (đã kiểm bằng `git merge-base --is-ancestor`). Thuộc tính ảnh `width`/`height`/`decoding`/`fetchpriority` có trên `ProductCard.astro:13` và `san-pham/[slug].astro:60-68`. Plan `docs/superpowers/plans/2026-12-19-engineering-hardening.md` có 88 checkbox `- [ ]`, 0 `- [x]`. Xem 8.3 | `git merge-base`, plan, file tương ứng |
| 21 | Favicon và placeholder dùng bảng màu cũ | Đúng. `favicon.svg` có fill `#ee4d2d`. `placeholder-product.svg` dùng slate | `storefront/public/*.svg` |
| 22 | `defaultOgImage` là ảnh SVG | ⚠ Đúng. Giá trị hiện tại là `'/placeholder-product.svg'`. Đổi sang raster (quyết định #13) | `site.config.ts:12`, `BaseLayout.astro:18,31-34` |
| 23 | `DECISIONS.md` N1–N8 là ràng buộc | Đúng. Thiết kế này tuân thủ N1, N2, N7, N8. N6 được xử lý ở quyết định #12 | `DECISIONS.md` |
| 24 | Chia sẻ: Web Share → clipboard | **Đã có trong code.** `ShareButton.astro` thử `navigator.share`, rồi `navigator.clipboard`, rồi `execCommand('copy')`. Toast hiện 2,5 giây. Spec giữ luồng này | `ShareButton.astro:40-66` |
| 25 | `404.astro` dùng `.btn-primary` | ⚠ **Reviewer nhận định sai.** `404.astro:9` dùng `class="share-btn"`, không có `.btn-primary` ở đâu trong `storefront/src`. Spec định nghĩa `.btn-primary` mới và chuyển 404 sang (quyết định #36) | `404.astro:9`, grep `btn-primary` (không có kết quả) |
| 26 | Hiện trạng trang chi tiết và footer | `<body>` không có class (`BaseLayout.astro:57`). `.site-header` sticky (`global.css:30`). Toast `position: fixed; bottom: 20px` (`global.css:443-444`). Footer chỉ có copyright (`BaseLayout.astro:76-78`), cỡ chữ 12px (`global.css:458`) | các dòng nêu trên |
| 27 | Lệnh kiểm tra có sẵn | `storefront/`: `npm run check` (`astro check`), `npm test` (`vitest run`). Root: `npm run format:check`. Tồn tại `.prettierrc.json` và `.prettierignore` | `storefront/package.json:10-11`, `package.json:13`, `ls -a` |

**Bằng chứng về ảnh hero** (đọc trực tiếp từ file nguồn, không phải từ mô tả của công cụ xem ảnh):
- Nguồn: file PNG tạm nằm ngoài repo (`C:\Users\dev\AppData\Local\Temp\claude\...\images\1.png`). Chưa có trong `storefront/public/`.
- Kích thước thực tế: **1280 × 720 px** (đọc từ IHDR), dung lượng **1.414.209 byte** (~1,4 MB), định dạng PNG.
- Nội dung đã xác nhận bằng mắt: phòng khách cổ điển, sofa nhung, lò sưởi đá cẩm thạch, cửa sổ khung gỗ, không có người.
- **Không đưa vào spec** các chi tiết chưa được xác nhận (ví dụ gương, thảm hoa văn, số lượng cửa sổ, bàn và ghế cụ thể). v1.1 có một số chi tiết như vậy; v1.2 đã gỡ bỏ.

---

## 3. Giả định (Assumptions)

- **A1.** Catalog quy mô nhỏ (`< 50` sản phẩm). Render toàn bộ lưới trên `/` cùng `/catalog.json` cho lọc phía client, giữ tốc độ và HTML nhẹ (giữ từ bản gốc).
- **A2.** Tagline, `description`, `hero.eyebrow`, `hero.title`, `hero.subtitle`, `hero.ctaLabel` là placeholder trung tính. Chủ shop phải xác nhận trước khi go-live. Mục `brandStory` chưa có nội dung nên ẩn.
- **A3.** Ảnh phòng khách do người dùng cung cấp và họ có quyền sử dụng (xem Q2). Đây là **ảnh mood**, không phải ảnh sản phẩm của shop. Rủi ro thẩm mĩ: chủ shop cần xem lại ảnh trước khi go-live.
- **A4.** Dữ liệu minh họa trong demo chỉ để kiểm thử giao diện, không phải dữ liệu sản phẩm thật từ API.
- **A5.** Đổi giá hoặc trạng thái trong CMS chỉ lên website sau khi chủ shop bấm Xuất bản (Worker kích hoạt Cloudflare Pages Deploy Hook). Đây là hệ quả của SSG.
- **A6.** Ảnh hero chuyển từ PNG sang JPEG để giảm dung lượng (chất lượng ~82, progressive). **Không** resize, **không** upscale. Đây là quyết định của spec và chưa thực hiện; dung lượng sau nén chưa đo. Có thể giữ PNG nếu chủ shop muốn.
- **A7.** Trình duyệt trong Zalo in-app thường không có `navigator.share`, nên Chia sẻ rơi về clipboard. **Chưa kiểm chứng trên thiết bị thật.**
- **A8.** Không có Admin UI để sửa thông tin shop (theo N1). Mọi thay đổi `site.config.ts` đi qua deploy lại Pages.
- **A9.** Thẻ sản phẩm và gallery dùng tỷ lệ `1:1`. Ảnh gốc không vuông được `object-fit: cover` cắt giữa.
- **A10.** Zalo và Facebook đọc được og:image là JPG/PNG 1280×720 (khuyến nghị kiến thức nền, **chưa kiểm chứng** bằng công cụ debug). Ảnh `coverUrl` của sản phẩm có thể là định dạng khác; spec chỉ fallback khi là placeholder, không kiểm định dạng.
- **A11.** Hành vi `<details>` và `matchMedia` trên trình duyệt Zalo in-app chưa kiểm chứng trên thiết bị thật.

---

## 4. Design System & Bảng màu (đã hiệu chỉnh WCAG 2.1 AA)

### 4.1. CSS Custom Properties (`storefront/src/styles/global.css`)

Tỷ lệ tương phản dưới đây được tính bằng công thức WCAG 2.1 trong Node.js (chạy inline, không lưu vào repo, không thêm dependency). Ngưỡng cho chữ thường là 4.5:1, cho thành phần UI là 3:1.

| Token | Mã màu | Vai trò | Tương phản đã kiểm chứng |
|---|---|---|---|
| `--bg` | `#FAF9F6` | Nền trang chính | — |
| `--surface` | `#FFFFFF` | Nền thẻ sản phẩm, control, bề mặt nổi | — |
| `--secondary` | `#E9E3D8` | Nền phụ (fallback hero, box thông số, badge, variant đang chọn) | — |
| `--border` | `#E5E1D9` | Đường phân cách, viền mảnh trang trí. **Không** dùng cho viền control | — |
| `--primary` | `#292820` | Nút CTA chính, tiêu đề, giá | `14.06:1` trên `--bg` (PASS) |
| `--on-primary` | `#FFFFFF` | Chữ đặt trên nền `--primary` hoặc trên overlay tối | `14.80:1` trên `--primary` (PASS) |
| `--text` | `#333333` | Nội dung chính | `12.00:1` trên `--bg`, `9.89:1` trên `--secondary` (PASS) |
| `--accent` | `#A47B52` | Điểm nhấn gỗ, **chỉ** trang trí, icon, viền nhấn. Không dùng cho chữ | `3.60:1` trên `--bg` (FAIL chữ) |
| `--accent-text` | `#7A5634` | Điểm nhấn gỗ cho chữ nhỏ, link hover trên nền sáng | `6.22:1` trên `--bg`, `6.55:1` trên `--surface` (PASS) |
| `--accent-text-alt` | `#6E4C2C` | Điểm nhấn gỗ cho chữ trên `--secondary` | `6.02:1` trên `--secondary` (PASS) |
| `--muted` | `#858178` | **Chỉ viền control** (ô tìm kiếm, chip, nút biến thể, select) để nhận diện là nút. Không dùng làm màu chữ hay icon có nghĩa | `3.69:1` trên `--bg` (đạt 3:1 cho thành phần UI, không đạt chữ) |
| `--muted-text` | `#635F57` | Thông tin phụ: breadcrumb, nhãn, chú thích, giá gạch, footer, th của bảng thông số | `6.03:1` trên `--bg`, `6.35:1` trên `--surface`, `4.98:1` trên `--secondary` (PASS) |
| `--muted-text-alt` | `#59554E` | Thông tin phụ trên `--secondary` | `5.80:1` trên `--secondary` (PASS) |
| `--hero-overlay` | `rgba(41,40,32,0.70)` | Lớp phủ tối trên ảnh hero (xem 6.1) | `--on-primary` trên ảnh trắng nhất đã tính: `5.52:1` (PASS). Với `0.65`: `4.75:1` (FAIL) |

Lưu ý về giá: bản cũ dùng `--brand` (`#ee4d2d`) cho giá, tương phản `3.66:1` trên trắng. Giá mới dùng `--primary` với weight 600, đạt AA.

### 4.2. Quy tắc nền tảng (đặt đầu `global.css`, đúng thứ tự)

1. `[hidden] { display: none !important; }`. Đây là fix gốc cho lỗi empty state (mục 2, dòng 7). Phải đứng trước mọi rule có `display` để không bị ghi đè.
2. `:root { ...tokens... }`, gồm `--radius: 8px`, `--header-h` (đo chiều cao header khi triển khai, không cố định trong spec), `--cta-h: 0px` (JS cập nhật, xem 6.2), và thang khoảng cách (4.4).
3. `*`, `body`, `[id] { scroll-margin-top: var(--header-h); }`.
4. `@media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }`. Không đặt `scroll-behavior` ngoài media này.
5. `:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }` áp dụng cho chip, nút, link, select, ô tìm kiếm.
6. Phần còn lại.

### 4.3. Bảng map màu hard-code sang token

Mọi màu hard-code trong `global.css` hiện tại phải được thay bằng token. Không dùng hex lẻ ngoài khối `:root`.

| Giá trị cũ | Vị trí hiện tại (`global.css`) | Token mới |
|---|---|---|
| `--brand: #ee4d2d` | header nền (33), chip active (122-123), card-price (231), price-current (326), price-badge nền (338), variant active viền/chữ (375-376), share-btn viền/chữ (389-390), thumb active viền (298), breadcrumb hover (252) | Header: `--surface` nền, `--primary` chữ, viền dưới `--border`. Chip active, nút chính: `--primary` nền, `--on-primary` chữ. Giá: `--primary`. Hover/active nhỏ: `--accent-text`. Viền thumb active: `--primary` |
| `--brand-dark: #d73211` | chữ badge giảm giá (191) | Bỏ token. Xem `.badge-discount` bên dưới |
| `#ffe97a` | `.badge-discount` nền (190) | `--primary` nền, `--on-primary` chữ (14.80:1). Badge giảm giá luôn là khối đặc để đọc được trên ảnh |
| `#d73211` | `.badge-discount` chữ (191) | Xem dòng trên |
| `#f1f5f9` | `.card-media` nền (175), `.main-image` nền (277) | `--secondary` |
| `#fafafa` | `.price-box` nền (315), `.specs-table th` nền (433) | `--bg` |
| `#fff5f3` | `.variant-btn.active` nền (377), `.share-btn:hover` (400) | `--secondary` |
| `#111827` | `--text` (7), `.toast` nền (447), `.badge-oos` nền `rgba(17,24,39,.8)` (202) | `--text: #333333`. Toast: `--primary` nền, `--on-primary` chữ. Badge hết hàng: `rgba(41,40,32,0.88)` nền, `--on-primary` chữ |
| `#fff` | chip nền (112), chip active chữ (124), sort-select nền (133), variant-btn nền (364), share-btn nền (391), badge-oos chữ (203), site-header chữ (34), price-badge chữ (339) | Nền control: `--surface`. Chữ trên nền tối: `--on-primary` |
| `--muted: #6b7280` (bản cũ, dòng 8) | `.empty-state` (238), `.breadcrumb` (247), `.price-original` (332), `.variant-label` (353), `.specs-table th` (431), `.site-footer` (457) | Chữ: `--muted-text`. Viền control: `--muted` |
| `--bg: #f5f5f5`, `--border: #e5e7eb` | `:root` (dòng 4, 6) | `--bg: #FAF9F6`, `--border: #E5E1D9` |
| `rgba(0,0,0,0.08)` shadow | `.site-header` (35), `.product-card:hover` (169) | `rgba(41,40,32,0.08)` (bóng ấm, cùng tông `--primary`) |

Quy định áp dụng khi triển khai:

- Badge giảm giá: nền `--primary`, chữ `--on-primary` (ưu tiên độ tương phản).
- Viền control (ô tìm kiếm, chip, nút biến thể, select) dùng `--muted` (3,69:1). Viền 3:1 đủ để nhận diện thành phần UI theo WCAG 1.4.11. Không dùng `--muted` cho chữ hoặc icon có nghĩa.
- Biến thể đã chọn: viền `--primary`, nền `--secondary`, chữ `--primary` weight 600.
- **Accent (`--accent`)** chỉ dùng cho hai chỗ trang trí: đường kẻ 2px dưới H2 và viền icon trong placeholder SVG. Eyebrow của hero dùng chữ trắng `--on-primary` vì nằm trên overlay tối (không dùng `--accent-text`, vì `#7A5634` trên ảnh tối không đọc được).

### 4.4. Typography, khoảng cách & bo góc

- **Font stack (zero dependency):**
  - Tiêu đề (`--font-serif`): `Georgia, 'Times New Roman', 'Noto Serif', serif`. Kiểm tra hiển thị dấu tiếng Việt trên Android, iOS và Windows.
  - Nội dung và giá (`--font-sans`): `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`.
- **Thang cỡ chữ (7 cỡ, thay cho 8 cỡ hiện tại):**

| Cỡ | Dùng cho |
|---|---|
| 12px | Badge (`.badge-discount`, `.badge-oos`), tối thiểu |
| 14px | Nhãn, breadcrumb, chú thích, chip, nút phụ, footer, tên thẻ sản phẩm (weight 600) |
| 16px | Nội dung, mô tả sản phẩm (line-height 1.65), giá trên thẻ sản phẩm (weight 600) |
| 22px | H2 section; tên sản phẩm trên mobile |
| 24px | Giá hiện tại trên trang chi tiết (mobile và desktop, weight 600) |
| 28px | H1 hero trên mobile; tên sản phẩm trên desktop |
| 40px | H1 hero trên desktop |

- **Thang khoảng cách:** `--space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 24px; --space-6: 32px`.
- **Bo góc:** một giá trị `--radius: 8px` cho mọi control và thẻ (chip, nút, ô tìm kiếm, select, thẻ, toast). Không dùng pill.
- **Line-height:** `>= 1.5` cho nội dung, `>= 1.25` cho tiêu đề để không cắt dấu tiếng Việt chồng (`ắ`, `ề`, `ữ`, `ợ`).
- **Giá tiền:** `font-variant-numeric: tabular-nums; font-weight: 600; color: var(--primary)`. Không dùng màu nhấn cho giá.
- **Touch target:** chip, nút biến thể, nút CTA có `min-height: 44px` trên mobile.

### 4.5. Ảnh, favicon và placeholder

- **Placeholder SVG** (`storefront/public/placeholder-product.svg`): đổi sang bảng gỗ.
  - Nền `#E9E3D8` (`--secondary`).
  - Khung và biểu tượng: `#D8CDBA` và `#A47B52` (trang trí).
  - Chữ "Chưa có ảnh sản phẩm": `#59554E` (`5.80:1` trên `#E9E3D8`).
  - Không dùng slate `#64748b` như hiện tại.
- **Favicon** (`storefront/public/favicon.svg`): đổi nền từ `#ee4d2d` sang `--primary` `#292820`, giữ glyph trắng. Đây là thay đổi nhỏ do spec này đề xuất (quyết định #14).
- **Ảnh hero** (`storefront/public/hero-living-room.jpg`): xem 5.4 và 6.1. Ảnh được tạo từ file nguồn khi triển khai, không tạo ảnh mới.
- Placeholder SVG cũ: khung `#D8CDBA` trên nền `#E9E3D8` là hình trang trí, không phải thành phần cần đọc nên không áp WCAG 1.4.11. Chữ trên placeholder đạt 5.80:1.

---

## 5. Cấu trúc mở rộng `storefront/src/site.config.ts`

### 5.1. Nội dung đề xuất (đã điền thông tin kinh doanh)

Thay đổi so với v1.1: **bỏ `as const`**, khai báo `interface SiteConfig` với kiểu `string` tường minh. Lý do: với `as const`, `contact.hotlineTel` và `zaloUrl` thành literal type, so sánh `!== ''` gây lỗi TS2367 và `npm run check` fail (reviewer đã kiểm chứng bằng tsc 5.9.3). Đây là quyết định #19.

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

export interface SiteConfig {
  name: string;
  tagline: string;
  description: string;
  logo: string;
  favicon: string;
  defaultOgImage: string;
  locale: string;
  announcement: string;
  contact: {
    hotlineDisplay: string;
    hotlineTel: string;
    zaloUrl: string;
    address: string;
    hours: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    subtitle: string;
    ctaLabel: string;
    image: string;
    imageAlt: string;
  };
  livingSpaces: LivingSpaceConfig[];
  brandStory: { title: string; body: string };
  commitments: ServiceCommitment[];
}

/**
 * Cấu hình thương hiệu tĩnh (DECISIONS.md N1).
 * Mục để trống sẽ được ẩn, không có nội dung dự phòng.
 */
export const siteConfig: SiteConfig = {
  name: 'Xưởng Gỗ Sơn Hải',
  tagline: 'Nội thất gỗ tự nhiên — Tối giản & bền vững', // placeholder: chủ shop xác nhận
  description: 'Trưng bày các sản phẩm nội thất gỗ với thông số rõ ràng và tư vấn trực tiếp.', // placeholder: chủ shop xác nhận
  logo: '/favicon.svg',
  favicon: '/favicon.svg',
  defaultOgImage: '/hero-living-room.jpg', // raster (xem 5.4)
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
  livingSpaces: [], // rỗng thì ẩn section và link nav #khong-gian (P0)
  brandStory: {
    title: 'Triết lý thiết kế',
    body: '', // để trống thì ẩn section
  },
  commitments: [], // mảng rỗng thì ẩn section
};
```

### 5.2. Quy tắc render có điều kiện

| Khối | Điều kiện hiển thị |
|---|---|
| Announcement Bar | `announcement !== ''` |
| Nút Gọi điện | `contact.hotlineTel !== ''` |
| Nút Zalo | `contact.zaloUrl !== ''` |
| Thanh CTA đáy (mobile) | có ít nhất một trong hai nút trên (xem 6.2) |
| Dòng địa chỉ, giờ mở cửa ở footer | từng dòng có giá trị |
| Section Không gian sống và link nav `#khong-gian` | `livingSpaces.length > 0` |
| Section Triết lý thiết kế và link nav `#cau-chuyen` | `brandStory.body !== ''` |
| Section Cam kết dịch vụ | `commitments.length > 0` |
| Ảnh hero | có `hero.image`. Nếu không có, nền `--secondary` và chữ `--primary` (không dùng `--on-primary`) |

Nguyên tắc: không bao giờ hiển thị thông tin liên hệ hay chính sách giả.

### 5.3. Quy tắc `livingSpaces`

- `categorySlugs` ánh xạ tới `categories[].slug` từ API **lúc build** (trong `index.astro`). Lúc build sinh `data-category-ids` là danh sách `category.id` tương ứng. Không đổi schema API.
- Slug không tồn tại hoặc không có sản phẩm: `console.warn` lúc build, bỏ slug đó. Thẻ ẩn nếu sau lọc không còn sản phẩm nào.
- Bấm thẻ Không gian sống: đặt bộ lọc là **tập các danh mục** của không gian đó (xem 6.1). Chips không highlight; thay vào đó hiện nhãn "Đang lọc: {tên không gian}". Bấm chip danh mục sẽ thay thế bộ lọc bằng một danh mục. Bấm "Tất cả" reset.
- P0 ship với `livingSpaces: []`, nên section Không gian sống **chưa hiển thị** cho đến khi chủ shop điền nội dung.

### 5.4. Ảnh OG và favicon

- `defaultOgImage` = `/hero-living-room.jpg`: raster, 1280×720 (16:9). Khuyến nghị chuẩn 1200×630 (≈1.91:1) sẽ được cover-crop nhẹ. Không upscale.
- Trang chi tiết sản phẩm: `ogImage = product.coverUrl === PLACEHOLDER_IMAGE ? siteConfig.defaultOgImage : product.coverUrl` (`PLACEHOLDER_IMAGE` tại `catalog.ts:72`). Khi sản phẩm chưa có ảnh, og:image rơi về ảnh raster mặc định. Đây là quyết định #29 và trả lời câu hỏi Q6 của v1.1.
- Favicon: đổi nền theo quyết định #14.

---

## 6. Kiến trúc trang & Luồng dữ liệu

### 6.0. Quy tắc nền tảng chung

- `global.css` mở đầu bằng `[hidden] { display: none !important; }` (mục 4.2).
- `BaseLayout.astro`:
  - Meta viewport đổi thành `width=device-width, initial-scale=1.0, viewport-fit=cover`. Thiếu `viewport-fit=cover` thì `env(safe-area-inset-bottom)` của thanh CTA không có tác dụng.
  - **Thêm prop `pageClass?: string`** và gắn vào `<body class={pageClass}>` (hiện `BaseLayout.astro:57` không có class). Trang chi tiết truyền `pageClass="page-product"`. Đây là thay đổi cần làm, quyết định #24.
  - Footer hiển thị nội dung theo mục 6.1 (7). Cỡ chữ 14px.
  - Không đổi `showSearch` mặc định (`false`). Trang chi tiết không có ô tìm kiếm.
- Giữ nguyên các thuộc tính đã có trên `main` (kế hoạch hardening yêu cầu, xem 8.3):
  - `width`, `height`, `decoding="async"` trên mọi ảnh.
  - `fetchpriority="high"` trên ảnh chính (ảnh hero và ảnh gallery chính).
  - `loading="lazy"` trên thumbnail và thẻ sản phẩm (không lazy trên hero).
  - Giá trị khớp `scripts/ci-assert.mjs` (dòng 69, 78): `width="840"`, `height="840"`, `fetchpriority="high"`, `width="400"`, `height="400"`, `loading="lazy"`.
- Sticky: header chỉ sticky trên trang chủ. Trang chi tiết dùng `body.page-product .site-header { position: static; }`.
- Anchor: `<section id="san-pham">` là đích của nút cuộn và link nav. `[id] { scroll-margin-top: var(--header-h) }` (4.2) để tiêu đề không bị header che.

### 6.1. Trang chủ & Khám phá danh mục (`/`)

1. **Announcement Bar:** chỉ render khi `siteConfig.announcement !== ''`.
2. **Header:** logo và tên `Xưởng Gỗ Sơn Hải`, ô tìm kiếm tiếng Việt không dấu (chuẩn hoá NFD, bỏ dấu, `đ → d`, không phân biệt hoa thường). Link neo chỉ hiện khi section tương ứng được render: `#khong-gian` (khi có `livingSpaces`), `#san-pham` (luôn có), `#cau-chuyen` (khi có `brandStory.body`). Tìm kiếm theo tên sản phẩm.
3. **Hero:**
   - Dùng thẻ `<img>` **tuyệt đối** (`position: absolute; inset: 0; object-fit: cover; width: 100%; height: 100%`), không dùng CSS `background-image`. Thuộc tính: `src="/hero-living-room.jpg"`, `alt` lấy từ `hero.imageAlt`, `width="1280" height="720"`, `fetchpriority="high"`, `decoding="async"`. **Không lazy** (hero là phần tử LCP).
   - Lớp phủ `var(--hero-overlay)` (`rgba(41,40,32,0.70)`) bên trên ảnh, dưới chữ. Chữ dùng `--on-primary`. Eyebrow có đường kẻ 24px `--accent` phía trước, không dùng `--accent-text`.
   - Lý do 0.70 thay vì 0.65: tính trên ảnh trắng nhất, `--on-primary` đạt `5.52:1` với 0.70, và chỉ `4.75:1` với 0.65 (không đạt AA). Quyết định #20.
   - H1: 28px mobile, 40px desktop. Nút CTA `.btn-primary` đảo màu trên ảnh: nền `--surface`, chữ `--primary` (`14.80:1`). Nút cuộn tới `#san-pham`.
   - Ảnh này là **ảnh mood**, không phải ảnh sản phẩm của shop (A3). Rủi ro thẩm mĩ cần chủ shop xem lại (Q2).
   - Độ phân giải: ảnh 1280×720 px, nhỏ hơn 1600 px ngang. Trên màn hình retina (2x) ảnh sẽ mờ. Nếu chủ shop có bản gốc tối thiểu 1600 px ngang, thay vào (Q3). P0 chấp nhận 1280 px, không upscale.
   - Fallback khi không có ảnh (`hero.image` rỗng): nền `--secondary`, chữ `--primary` (không dùng overlay, không dùng `--on-primary`). Quyết định #20.
4. **Không gian sống (`#khong-gian`):** render từ `siteConfig.livingSpaces` sau khi lọc theo `category.slug` có sản phẩm lúc build (mục 5.3). Bấm thẻ: đặt bộ lọc là tập danh mục của không gian đó, hiện nhãn "Đang lọc: {tên không gian}", cuộn tới `#san-pham`.
5. **Khu vực sản phẩm (`<section id="san-pham">`):** một DOM duy nhất cho mỗi control. Không có hai `#sort-select`.
   - **Chips danh mục:** lấy từ `categories` API, cộng chip `Tất cả` ở đầu. Chỉ chọn một (single-select): tập chọn luôn có tối đa một danh mục hoặc là `Tất cả`. Mỗi chip có `aria-pressed`. **Một hàng cuộn ngang** trên mọi kích thước: `.chips { flex-wrap: nowrap; overflow-x: auto; }` (hiện là `flex-wrap: wrap` tại `global.css:104-108`). Chips nằm **ngoài** `<details>`, luôn hiển thị. Quyết định #25.
   - **Nhãn bộ lọc:** khi đang lọc (không gian sống hoặc danh mục), hiện dòng "Đang lọc: {tên}" kèm nút xóa. Khi là `Tất cả`, không hiện nhãn.
   - **`<details>` "Lọc & sắp xếp"** (chỉ mobile) chứa hai select:
     - Lọc giá: select `#price-select` với các option:
       - `Tất cả`
       - `Dưới 3 triệu`: `[0, 3.000.000)`
       - `3–10 triệu`: `[3.000.000, 10.000.000)`
       - `10–20 triệu`: `[10.000.000, 20.000.000)`
       - `Từ 20 triệu`: `[20.000.000, ∞)`
       - Khoảng là **nửa mở** `[min, max)`. Ví dụ 10 triệu thuộc `10–20 triệu`. Lọc theo `displayMinPrice` (giá "Giá từ").
     - Sắp xếp: select `#sort-select` với các option `Mặc định` (`sort_order` rồi `updated_at`, mặc định), `Giá thấp → cao`, `Giá cao → thấp`. Nhãn "Mới nhất" bị bỏ (quyết định #6).
     - Cả hai select dùng `aria-label` riêng.
   - **Desktop (≥768px):** `<details>` luôn mở, phần tóm tắt (`summary`) bị ẩn để không thu gọn được. Hai select hiển thị ngang trên cùng một hàng với chips.
   - **Cơ chế JS (một dòng logic):** `<details>` có thuộc tính `open` mặc định trong HTML (để không có JS vẫn thấy bộ lọc). Script đặt trạng thái theo kích thước màn hình:
     ```js
     const filterDetails = document.querySelector('.filter-details');
     const mq = window.matchMedia('(min-width: 768px)');
     const sync = () => { filterDetails.open = mq.matches; };
     sync();
     mq.addEventListener('change', sync);
     ```
     Trình duyệt không hỗ trợ `addEventListener` trên `MediaQueryList` (rất cũ) được coi là ngoài phạm vi P0. Quyết định #27.
   - **Lưới sản phẩm:** 2 cột dưới 768px, **3 cột** từ 768px, **4 cột** từ 1024px. Thay đổi so với hiện tại (2 → 4 → 5 tại `global.css:136-153`). Quyết định #26.
   - **Thẻ sản phẩm:** ảnh tỷ lệ `1/1` (quyết định #7), `object-fit: cover`, `width="400" height="400" loading="lazy" decoding="async"`, `onerror` chuyển sang `/placeholder-product.svg` một lần: `onerror="this.onerror=null;this.src='/placeholder-product.svg'"`. Thẻ hiển thị:
     - Badge giảm giá `-XX%` (`--primary` nền, `--on-primary` chữ, 12px).
     - Badge `Hết hàng` khi `effectiveOutOfStock` (nền `rgba(41,40,32,0.88)`, chữ `--on-primary`, 12px).
     - Tên sản phẩm tối đa 2 dòng (14px, weight 600).
     - Giá `Giá từ {displayMinPrice}` (16px, weight 600, `--primary`).
   - **Empty state (`#empty-state`):** hiện khi `filtered.length === 0`. Có nút **"Xóa bộ lọc"** đưa chip về `Tất cả`, giá về `Tất cả`, sắp xếp về `Mặc định` và xóa ô tìm kiếm. Nhờ `[hidden]` ở đầu CSS, mọi `.product-card` bị ẩn đúng.
   - Lọc chỉ làm ở phía client, không đồng bộ lên URL (giữ quyết định N6).
6. **Câu chuyện thương hiệu (`#cau-chuyen`) và Cam kết dịch vụ:** render có điều kiện theo mục 5.2. Hiện chưa có nội dung nên ẩn.
7. **Footer:** luôn có tên thương hiệu và copyright. Các dòng sau chỉ hiện khi có cấu hình: hotline (`hotlineDisplay`, liên kết `tel:`), Zalo, địa chỉ, giờ mở cửa. Không để dòng trống. Cỡ chữ 14px, màu `--muted-text`. Hiện tại footer chỉ có copyright (`BaseLayout.astro:76-78`).

### 6.2. Trang chi tiết sản phẩm (`/san-pham/[slug]/`)

- **Body class:** `pageClass="page-product"` (mục 6.0). Header static trên trang này.
- **Breadcrumb:** `Trang chủ / <danh mục, bỏ qua nếu null> / <tên sản phẩm>`. Chữ `--muted-text`, hover `--accent-text`. Không dùng `--muted` cho chữ.
- **Gallery:**
  - Ảnh chính tỷ lệ `1/1`, `object-fit: cover`, `width="840" height="840" fetchpriority="high" decoding="async"` (giữ nguyên như `main`).
  - Dải thumbnail cuộn ngang (`width="64" height="64" loading="lazy" decoding="async"`). Mỗi thumbnail là `button` có `aria-label` và `aria-pressed`.
  - Chọn biến thể có `image_url` thì đổi ảnh chính và cập nhật thumbnail active. Nếu ảnh biến thể không nằm trong gallery, bỏ highlight thumbnail cũ.
  - **Xử lý lỗi ảnh** (sửa lỗi tại `san-pham/[slug].astro`, quyết định #30): mỗi lần `src` đổi, gắn lại `onerror` để không bị gỡ sau lần lỗi đầu:
    ```js
    function setMainImage(src) {
      img.onerror = () => { img.onerror = null; img.src = '/placeholder-product.svg'; };
      img.src = src;
    }
    ```
- **Khối giá:**
  - Tên sản phẩm: H1 22px mobile, 28px desktop, font serif.
  - Giá hiện tại: 24px, weight 600, `--primary`.
  - Giá gạch ngang: `--muted-text`.
  - Badge giảm giá: `--primary` nền, `--on-primary` chữ.
  - Badge `Hết hàng` khi `isOos` (định nghĩa dưới đây).
- **Chọn biến thể** (chỉ render khi `variants.length > 0`, sắp theo `sort_order`):
  - Nút có `aria-pressed`, `min-height: 44px` trên mobile.
  - Viền `--muted` (không dùng `--border` cho control). Chữ `--primary`.
  - Biến thể đang chọn: viền `--primary`, nền `--secondary`, chữ `--primary` weight 600.
  - **Biến thể hết hàng:** chữ `--muted-text`, viền `--muted`, kèm hậu tố `· Hết hàng` (14px, `--muted-text`). **Không** dùng `opacity` (`opacity: .55` làm `#333` còn `3.23:1`, không đạt AA). Vẫn bấm được để khách hỏi, quyết định #22.
  - Chọn biến thể cập nhật giá, badge, ảnh chính và dòng "Đang xem".
  - Biến thể mặc định là biến thể đầu tiên `active` (`initialVariant`, như `san-pham/[slug].astro:22`), nếu không có thì biến thể đầu tiên.
- **Định nghĩa `isOos`** (khớp logic `initialOutOfStock` hiện tại, `san-pham/[slug].astro:26-27`):
  `isOos = product.status === 'out_of_stock' || selectedVariant?.status === 'out_of_stock'`.
  - Trường hợp sản phẩm không có biến thể: `isOos = product.status === 'out_of_stock'`. Không render Variant Selector.
  - Khi `isOos`: badge `Hết hàng` hiện, và nút Zalo đổi nhãn thành **"Hỏi khi có hàng"**. Nút Gọi điện giữ nhãn "Gọi điện". Hành vi (liên kết tel/Zalo) không đổi, quyết định #10.
- **Thanh CTA (một component duy nhất):**
  - Chỉ render khi có ít nhất một trong hai nút (`hotlineTel` hoặc `zaloUrl` không rỗng).
  - Cấu trúc: `<nav class="cta-bar" aria-label="Liên hệ nhanh">` chứa giá, dòng "Đang xem: {tên biến thể} · {giá}" (một dòng, cắt bằng `text-overflow: ellipsis`), nút **Gọi điện** (`tel:`) và **Nhắn Zalo** (`zaloUrl`, hoặc "Hỏi khi có hàng" khi `isOos`).
  - **Dưới 768px:** `position: fixed; bottom: 0; left: 0; right: 0;` nền `--surface`, viền trên `--border`, `padding: 8px 12px calc(8px + env(safe-area-inset-bottom))`, nút `min-height: 44px`.
  - **Từ 768px:** `position: static`, nằm trong cột thông tin sản phẩm ngay dưới chọn biến thể. Không fixed, không padding đáy.
  - Chỉ có **một** bộ nút trong DOM. Không dùng hai bộ nút ẩn bằng CSS. Quyết định #23.
  - **Chiều cao không cố định:** JS đo `offsetHeight` của `.cta-bar` bằng `ResizeObserver` và ghi vào `--cta-h` trên `document.documentElement`. Dưới 768px, `body.page-product { padding-bottom: var(--cta-h); }` và toast dùng `bottom: calc(var(--cta-h) + 16px)`. Không dùng con số 84px cố định.
  - **Kiểm tra bắt buộc ở 375px:** giá, dòng "Đang xem" và hai nút 44px phải nằm gọn, chiều cao thanh CTA đo được và ghi vào báo cáo (checklist mục 9).
- **Chia sẻ:** nút `ShareButton` nằm **inline** dưới khối thông tin, không nằm trong thanh CTA (để thanh CTA chỉ có giá, "Đang xem" và hai nút chính).
  - Luồng code hiện có (`ShareButton.astro:50-66`) được giữ: `navigator.share` nếu có, rồi `navigator.clipboard`, rồi `execCommand('copy')`.
  - Toast (`.toast`, `position: fixed`) hiển thị 2,5 giây, có `role="status"` và `aria-live="polite"`. Nội dung: "Đã sao chép liên kết" khi thành công, "Không thể sao chép liên kết" khi lỗi. Dưới 768px toast đặt phía trên thanh CTA (`bottom: calc(var(--cta-h) + 16px)`), không đè thanh CTA. Quyết định #16.
  - Trình duyệt trong Zalo in-app thường không có `navigator.share`, nên Chia sẻ rơi về clipboard (A7).
- **Thông số kỹ thuật (`specs`):** bảng render theo `sort_order` khi `specs.length > 0`. Nhãn `th` dùng `--muted-text`, nền `--bg`.
- **Mô tả sản phẩm:** plain text (`white-space: pre-line`, 16px, line-height 1.65).
- **Meta:** `og:image` theo mục 5.4 (rơi về `defaultOgImage` khi sản phẩm chưa có ảnh).

---

### 6.3. Trang 404 (`404.astro`)

- Nút "Quay về trang chủ" (`404.astro:9`) đổi từ `class="share-btn"` sang `.btn-primary` (định nghĩa mới: nền `--primary`, chữ `--on-primary`, `min-height: 44px`). Quyết định #36.
- Tiêu đề và nội dung dùng `--text` và `--muted-text`.

### 6.4. Sơ đồ file cần thay đổi trong `storefront/`

| File | Thay đổi |
|---|---|
| `storefront/src/site.config.ts` | Bỏ `as const`, thêm `interface SiteConfig` (5.1). Điền thông tin Xưởng Gỗ Sơn Hải |
| `storefront/src/styles/global.css` | `[hidden]` đầu file, token mới (4.1, 4.3), thang cỡ chữ và khoảng cách (4.4), `scroll-margin-top`, `prefers-reduced-motion`, `:focus-visible`, `.chips` một hàng cuộn, lưới 2 → 3 → 4, `.cta-bar`, `.btn-primary`, footer, toast |
| `storefront/src/layouts/BaseLayout.astro` | `viewport-fit=cover`, prop `pageClass` (6.0), Announcement Bar có điều kiện, footer có nội dung (6.1 mục 7), bỏ class cũ nếu không dùng |
| `storefront/src/components/ProductCard.astro` | Tỷ lệ `1/1`, badge và giá theo bảng màu mới, `onerror` một lần, giữ `width`/`height`/`loading`/`decoding` |
| `storefront/src/components/ShareButton.astro` | Giữ luồng `navigator.share` → clipboard → `execCommand`. Đổi màu. Thêm `role="status"` cho toast |
| `storefront/src/pages/index.astro` | Hero (`<img>` tuyệt đối), `<section id="san-pham">`, chips single-select, nhãn "Đang lọc", `<details class="filter-details">` với hai select, empty state có "Xóa bộ lọc", map `categorySlugs` lúc build |
| `storefront/src/pages/san-pham/[slug].astro` | Gallery `1/1` giữ thuộc tính, `setMainImage` gắn lại `onerror`, `isOos`, một `.cta-bar`, `ShareButton` inline |
| `storefront/src/pages/404.astro` | Nút `.btn-primary` (6.3) |
| `storefront/public/placeholder-product.svg` | Đổi sang bảng gỗ (4.5) |
| `storefront/public/favicon.svg` | Nền `--primary` (quyết định #14) |
| `storefront/public/hero-living-room.jpg` | Ảnh hero, tạo từ file nguồn khi triển khai (A6). Không tạo ảnh mới |
| `storefront/src/lib/filter.ts` và `filter.test.ts` (khuyến nghị, không bắt buộc) | `filterAndSort` là hàm thuần để test bằng Vitest, cùng bộ test `catalog.ts`. Quyết định #35 |

**Không thay đổi:** `worker/**`, `storefront/src/lib/env.ts`, `storefront/src/lib/catalog.ts` (không đổi schema và không đổi logic tính giá), `storefront/astro.config.mjs`, `storefront/package.json`, `package.json`. Không thêm dependency.

---

## 7. Xử lý trường hợp biên & lỗi

| Tình huống | Cách xử lý |
|---|---|
| `category.slug` trong `livingSpaces` không có trong API | `console.warn` lúc build, bỏ slug đó, ẩn thẻ nếu không còn sản phẩm |
| `livingSpaces` rỗng (P0) | Ẩn section và link nav `#khong-gian` |
| Sản phẩm có `category_id === null` | Vẫn hiện ở `Tất cả`. Breadcrumb bỏ qua phần danh mục |
| Sản phẩm không có ảnh | `coverUrl` là `PLACEHOLDER_IMAGE` (`catalog.ts:72`). og:image rơi về `defaultOgImage` (5.4) |
| Sản phẩm không có biến thể | Dùng `base_price` và `original_price`. Không render Variant Selector. `isOos = product.status === 'out_of_stock'` |
| Tất cả biến thể `out_of_stock` | `effectiveOutOfStock = true`, `displayMinPrice = min(variants.price)` (khớp `catalog.ts:110-114`), badge `Hết hàng`, nút Zalo "Hỏi khi có hàng" |
| Product `status = 'out_of_stock'` nhưng có biến thể `active` | Product thắng: `isOos = true` (khớp `catalog.ts`) |
| Biến thể đang chọn hết hàng | Badge `Hết hàng` trên khối giá, nút Zalo "Hỏi khi có hàng", biến thể vẫn bấm được (#22) |
| Ảnh R2 lỗi hoặc 404 | `onerror` đặt `this.onerror=null` rồi đổi `src` sang placeholder. Gắn lại mỗi lần `setMainImage` đổi `src` (#30) |
| `filtered.length === 0` | Nhờ `[hidden]`, mọi `.product-card` ẩn. `#empty-state` hiện, có nút "Xóa bộ lọc" |
| Chưa có hotline hoặc Zalo | Ẩn đúng nút đó. Nếu cả hai trống thì ẩn luôn `.cta-bar`, không hiển thị số hay link giả |
| Chưa có địa chỉ, giờ, câu chuyện, cam kết | Ẩn section hoặc dòng đó (5.2) |
| Mô tả sản phẩm rỗng | Ẩn section "Mô tả sản phẩm" |
| Tên hoặc giá dài ở 375px | Dòng "Đang xem" cắt bằng ellipsis. `.cta-bar` đo chiều cao bằng `ResizeObserver` (#23), không dùng con số cố định |
| Mở bằng Zalo in-app trên iOS hoặc Android | `viewport-fit=cover`, `env(safe-area-inset-bottom)`, body có padding đáy theo `--cta-h`. Thanh CTA không che footer |
| Trình duyệt không có `navigator.share` | Rơi về clipboard, toast (6.2) |
| Link sản phẩm `hidden` | Không có trang tĩnh, rơi vào `/404`. Hành vi SSG đã có, không đổi |
| `catalog.json` lỗi khi tải phía client | Giữ lưới SSR, không xóa (hành vi đang có trong `index.astro`) |
| Dữ liệu CMS đã đổi nhưng chưa publish | Storefront vẫn hiện dữ liệu cũ đến khi chủ shop bấm Xuất bản (A5) |
| Ảnh hero thiếu | Nền `--secondary` với chữ `--primary`, không bị vỡ layout (5.2) |
| Ảnh `coverUrl` không phải JPG/PNG | Spec không kiểm định định dạng (A10). Ghi nhận là rủi ro với og:image |

---

## 8. Nhật ký quyết định & kết quả review

### 8.1. Quyết định đã khóa

Quyết định #1–#4 giữ từ bản nháp. Quyết định #5 trở đi được thêm khi xử lý vòng review. Mục **(v1.2)** đánh dấu quyết định mới hoặc đổi trong vòng 2. Quyết định #17 của v1.1 đã bị bỏ (xem bên dưới).

| # | Quyết định | Phương án khác đã cân nhắc | Lý do chọn |
|---|---|---|---|
| #1 | Giữ Astro SSG tĩnh, không giỏ hàng, thanh toán, hay API mới | Giỏ hàng `localStorage`, backend e-commerce đầy đủ | YAGNI, tận dụng hạ tầng Cloudflare hiện có |
| #2 | API `/api/build/catalog` là nguồn dữ liệu chính, `site.config.ts` là lớp biên tập | Tự động 100% từ API | Trình bày thương hiệu gỗ mà không sửa DB hay Admin |
| #3 | CTA tối giản: Gọi điện, Zalo, Chia sẻ | Nút copy biến thể, danh sách quan tâm `localStorage` | Giữ tinh thần tối giản đã chốt |
| #4 | Phương án A: Pure YAGNI (vanilla CSS, không route `/danh-muc/[slug]/`, không tự lọc `specs`) | Phương án B, C (Tailwind, refactor lớn) | Không thêm dependency, ít bảo trì |
| #5 | Tách hai vai trò xám: `--muted` chỉ cho viền control, `--muted-text` cho chữ | Một token xám cho cả hai | `#858178` không đạt chữ (3.69:1) |
| #6 | Nhãn sắp xếp "Mới nhất" đổi thành "Mặc định" | Thêm sort theo `updated_at` | Thứ tự thực tế là `sort_order` rồi `updated_at` (`index.astro:90-92`) |
| #7 | Thẻ sản phẩm và gallery đều `1/1` | `4/3` cho thẻ | Đồng nhất với gallery |
| #8 | Trang chi tiết: header không sticky, không có ô tìm kiếm | Giữ sticky | Giữ không gian đọc trên màn hình nhỏ |
| #9 | (v1.2) Mobile: lọc giá và sắp xếp gom vào `<details>`. **Một DOM duy nhất**. Một dòng JS đặt `open` theo `matchMedia('(min-width:768px)')` và cập nhật khi đổi kích thước | Hai bộ select ẩn/hiện bằng CSS (`#sort-select` lặp). Gộp thành một select | Tránh trùng ID. `<details>` không cần JS để hiện, JS chỉ đồng bộ trạng thái mở theo màn hình |
| #10 | (v1.2) Biến thể hết hàng: chỉ nút Zalo đổi nhãn thành "Hỏi khi có hàng". Nút Gọi giữ nguyên. Hành vi không đổi | Ẩn CTA hoặc vô hiệu hóa | Khách vẫn hỏi được. Không đổi hành vi |
| #11 | Dòng "Đang xem: {biến thể} · {giá}" trong thanh CTA | Nút copy thông tin biến thể (bị loại theo #3) | Gọi và Zalo không mang ngữ cảnh biến thể |
| #11b | `history.replaceState` với `#variant-id` không làm trong P0 | Làm ngay | YAGNI. Ghi nhận cho P1, không hỏi chủ shop |
| #12 | N6 giữ nguyên: lọc và tìm kiếm không đồng bộ lên URL | Đồng bộ query string | Giữ N6 |
| #13 | `defaultOgImage` và fallback hero dùng ảnh raster, không SVG | Giữ SVG | og:image nên là raster (kiến thức nền, A10) |
| #14 | Favicon đổi nền sang `--primary` | Giữ `#ee4d2d` | Bỏ hoàn toàn tông cam. Thay đổi tự thêm, ghi là quyết định của spec (Q7) |
| #15 | Badge giảm giá: nền `--primary`, chữ `--on-primary` | Nền `#ffe97a`, chữ `--accent-text` | 14.80:1 |
| #16 | Toast chia sẻ đặt phía trên thanh CTA đáy trên mobile (`bottom: calc(var(--cta-h) + 16px)`) | Giữ `bottom: 20px` | Toast bị thanh CTA đè |
| #17 | (v1.2) **Đã bỏ** cảnh báo `[` trong tên (v1.1 §5.3). Không còn `console.warn` cho placeholder | Giữ cảnh báo | Tên đã điền thật, YAGNI |
| #18 | Ảnh hero chuyển PNG sang JPEG (chất lượng ~82, progressive), không resize, không upscale | Giữ PNG | PNG 1,4 MB làm chậm trang chủ. Chưa đo kích thước sau nén (A6) |
| #19 | (v1.2) Bỏ `as const` trong `site.config.ts`, khai báo `interface SiteConfig` với kiểu `string` | Giữ `as const` | Với `as const`, so sánh `!== ''` gây TS2367 và `npm run check` fail |
| #20 | (v1.2) Lớp phủ hero `rgba(41,40,32,0.70)`, chữ `--on-primary` | `0.65` | Tính trên ảnh trắng nhất: 0.70 cho `5.52:1`, 0.65 chỉ `4.75:1` |
| #21 | (v1.2) Hero là `<img>` tuyệt đối, `fetchpriority="high"`, không lazy, `alt` có nghĩa | CSS `background-image` | Hero là phần tử LCP, cần tải sớm và có `alt` |
| #22 | (v1.2) Biến thể hết hàng không dùng `opacity`. Chữ `--muted-text`, viền `--muted`, vẫn bấm được | `opacity: .55` | `opacity .55` làm `#333` còn `3.23:1`, không đạt AA |
| #23 | (v1.2) **Một** component `<nav class="cta-bar">`: `position: fixed` dưới 768px, `static` từ 768px. Chiều cao đo bằng `ResizeObserver`, ghi vào `--cta-h`. Chia sẻ đặt inline ngoài thanh CTA | Hai bộ nút ẩn bằng CSS, con số 84px cố định | Một DOM, không trùng ID, không lệch khi đổi cỡ chữ |
| #24 | (v1.2) Thêm prop `pageClass` vào `BaseLayout.astro`. Trang chi tiết dùng `page-product` để header static | Logic riêng trong từng trang | Một nơi quản lý bố cục chung |
| #25 | (v1.2) Chips single-select (tập tối đa một phần tử), một hàng cuộn ngang, nằm ngoài `<details>`, có nhãn "Đang lọc" | Chips nhiều chọn, chips wrap | Đơn giản, khớp với bộ lọc của Không gian sống. Sửa `flex-wrap` tại `global.css:104-108` |
| #26 | (v1.2) Lưới 2 cột dưới 768px, **3 cột** từ 768px, **4 cột** từ 1024px | 2 → 4 → 5 (hiện tại, `global.css:136-153`) | Thẻ rộng hơn, tên 2 dòng dễ đọc trên tablet |
| #27 | (v1.2) `<details>` đồng bộ `open` bằng `matchMedia`, không tạo DOM thứ hai | CSS-only | Trạng thái mở phải đổi theo màn hình. Trình duyệt rất cũ ngoài phạm vi P0 |
| #28 | (v1.2) `[id] { scroll-margin-top: var(--header-h) }`. `scroll-behavior: smooth` chỉ trong `@media (prefers-reduced-motion: no-preference)` | Không xử lý | Tiêu đề neo không bị header che. Tôn trọng cài đặt giảm chuyển động |
| #29 | (v1.2) og:image của sản phẩm: nếu `coverUrl === PLACEHOLDER_IMAGE` thì dùng `siteConfig.defaultOgImage` (raster) | Giữ SVG | Trả lời Q6 của v1.1 |
| #30 | (v1.2) `setMainImage(src)` gắn lại `onerror` mỗi lần đổi `src` | Gắn một lần | Biến thể đổi ảnh vẫn có fallback |
| #31 | (v1.2) `aria-pressed` cho chip, nút biến thể, thumbnail. `role="status"` cho toast. `:focus-visible` rõ cho chip, nút, CTA, select | Không xử lý | WCAG và dùng bàn phím |
| #32 | (v1.2) Footer: tên, copyright, và hotline/Zalo/địa chỉ/giờ khi có cấu hình. Cỡ chữ 14px | Chỉ copyright (hiện tại) | Khách tìm số điện thoại ở cuối trang |
| #33 | (v1.2) Khoảng giá nửa mở `[min, max)`, lọc theo `displayMinPrice`. Map `categorySlugs` → `category_id` lúc build, đặt `data-category-ids` | Map ở client | Không đổi API, không đổi schema |
| #34 | (v1.2) Không dùng. Nhãn sắp xếp là #6 | — | — |
| #35 | (v1.2) Khuyến nghị (không bắt buộc): tách `filterAndSort` thành hàm thuần trong `lib/filter.ts`, test bằng Vitest | Logic trong `<script>` như hiện tại | Test được logic lọc. Dự án đã có test cho `catalog.ts` |
| #36 | (v1.2) `404.astro` dùng `.btn-primary` định nghĩa mới, thay `.share-btn` | Giữ `.share-btn` | Nút quay về là hành động chính của trang |
| #37 | (v1.2) Thang cỡ chữ 7 cỡ (mục 4.4), thang khoảng cách 4/8/12/16/24/32, một radius `8px` cho mọi control và thẻ | Pill radius, 8 cỡ chữ | Bớt biến thể, dễ bảo trì |
| #38 | (v1.2) Thang và token lấy từ spec này. Không tạo token ngoài bảng 4.1 | Hex lẻ | Mục 4.3 không còn hex lẻ ngoài `:root` |

### 8.2. Kết quả review đã xử lý

**Vòng 1 (v1.0 → v1.1):** đã xử lý đầy đủ, xem bản v1.1 trong lịch sử git. Bảng cũ không chép lại ở đây để tránh trùng.

**Vòng 2 (v1.1 → v1.2):** 25 điểm từ hai reviewer độc lập, đã đối chiếu mã nguồn trên nhánh `feat/wood-furniture-redesign`.

| Điểm | Vấn đề | Xử lý trong v1.2 |
|---|---|---|
| 1 | `as const` gây TS2367 | Mục 5.1, quyết định #19 |
| 2 | Hero không có lớp phủ, không đủ tương phản | Mục 6.1 mục 3, quyết định #20, #21 |
| 3 | Biến thể hết hàng `opacity .55` | Mục 6.2, quyết định #10, #22 |
| 4 | Thanh CTA có hai bộ nút, 84px cố định | Mục 6.2, quyết định #23 |
| 5 | Chưa có cơ chế `pageClass` | Mục 6.0, quyết định #24 |
| 6 | `<details>` không cần JS là sai | Mục 6.1 mục 5, quyết định #27 |
| 7 | Chips có thể wrap, chọn nhiều | Mục 6.1 mục 5, quyết định #25 |
| 8 | Số cột lưới chưa thống nhất | Mục 6.1 mục 5, quyết định #26 |
| 9 | Anchor, scroll-margin, reduced-motion | Mục 6.0, quyết định #28 |
| 10 | og:image SVG | Mục 5.4, quyết định #13, #29, A10 |
| 11 | ARIA, toast, focus | Quyết định #31 |
| 12 | `.btn-primary` không tồn tại, footer | Mục 6.3, quyết định #36, #32 |
| 13 | Khoảng giá và map category | Mục 6.1 mục 5, quyết định #33 |
| 14 | `onerror` bị gỡ | Mục 6.2, quyết định #30 |
| 15 | Toast đè thanh CTA | Quyết định #16 |
| 16 | Viền control và touch target | Mục 4.1, 4.3, 6.2 |
| 17 | Mục 8.3 hardening | Mục 8.3 bên dưới |
| 18 | Cảnh báo `[` không cần | Quyết định #17 (đã bỏ) |
| 19 | Nhãn "Mới nhất" | Quyết định #6, mục 6.1 mục 5 |
| 20 | Nút "Xóa bộ lọc" thiếu ở checklist | Mục 6.1 mục 5, mục 9 |
| 21 | Logic lọc nên test được | Mục 6.4, quyết định #35 (khuyến nghị) |
| 22 | Badge 11px, footer | Mục 4.4 (cỡ tối thiểu 12px cho badge) |
| 23 | Thang cỡ chữ và khoảng cách | Mục 4.4, quyết định #37 |
| 24 | Vị trí dùng `--accent` | Mục 4.3 (hai chỗ trang trí, không dùng làm chữ) |
| 25 | Fallback Zalo in-app | Mục 6.2, A7, A11 |

**Ghi chú về điểm 12:** reviewer viết `404.astro` dùng `.btn-primary`. Kiểm tra cho thấy `404.astro:9` dùng `class="share-btn"`. Spec định nghĩa `.btn-primary` mới và chuyển 404 sang (quyết định #36).

### 8.3. Phần còn lại của plan `engineering-hardening`

**Đã có trên `main` (đã kiểm bằng `git merge-base --is-ancestor`):**
- Commit `0c436dc` (`feat(storefront): image dimension attributes`), `eba98bc` (env, sitemap, robots), `d60a67e` (spec và plan).
- Artifact từ plan: `.github/workflows/ci.yml`, `.nvmrc`, `.gitattributes`, `.prettierrc.json` (cùng `.prettierignore`), `scripts/ci-assert.mjs`.
- Thuộc tính ảnh trên `main`: `ProductCard.astro:13` (`width="400" height="400" loading="lazy" decoding="async"`), `san-pham/[slug].astro:60-68` (`width="840" height="840" fetchpriority="high" decoding="async"` và thumbnail `width="64"`).

**Chưa xác minh:** plan `docs/superpowers/plans/2026-12-19-engineering-hardening.md` có 88 checkbox `- [ ]`, 0 `- [x]`. Checkbox không đáng tin làm bằng chứng. Cần đối chiếu từng task với `git log` và file thực tế trước khi coi là xong.

**Thứ tự triển khai:**
1. Redesign rebase lên `main` hiện tại trước khi merge. Nhánh gốc tạo từ `0398961`, đã có `0c436dc` và `eba98bc`.
2. Giữ nguyên các thuộc tính ảnh (`width`, `height`, `fetchpriority`, `decoding`, `loading`). `scripts/ci-assert.mjs` (dòng 69, 78) kiểm tra các chuỗi này.
3. Sau rebase, chạy `ci-assert.mjs` và build để xác nhận thuộc tính còn đủ.

### 8.4. Trạng thái phê duyệt

- Bản nháp gốc ghi `APPROVED` dựa trên vai trò mô phỏng (Constraint Guardian, User Advocate, Integrator). Không phải phê duyệt của chủ shop.
- Trạng thái hiện tại: **Chờ duyệt**. Giữ nguyên qua v1.2.
- Chưa có builder check độc lập (subagent đọc spec như người xây dựng). Nên chạy trước khi tiến tới `writing-plans`.

---

## 9. Checklist kiểm thử khi triển khai

**Build và chất lượng mã**
- [ ] `npm run check` trong `storefront/` (`astro check`) pass, không lỗi TS2367 (quyết định #19).
- [ ] `npm test` trong `storefront/` (`vitest run`) pass.
- [ ] `npm run format:check` ở root pass (Prettier, kể cả file `.md` trong `docs/`).
- [ ] `npm run build` trong `storefront/` chạy sạch khi đủ 3 biến môi trường (`WORKER_API_URL`, `BUILD_API_KEY`, `SITE_URL`).
- [ ] Thiếu một trong 3 biến thì build fail (đúng hành vi fail-closed).
- [ ] `catalog.json` tải được, không có sản phẩm `hidden`.
- [ ] `grep` HTML build xác nhận `width`, `height`, `fetchpriority`, `decoding` còn trên ảnh chính và thumbnail (mục 8.3, `scripts/ci-assert.mjs`).

**Lọc và tìm kiếm**
- [ ] Gõ `ban an` (không dấu) và `zzzzz`: với `zzzzz`, `#empty-state` hiện đúng và **0** `.product-card` hiển thị trong DOM.
- [ ] Nút "Xóa bộ lọc" đưa chip, giá, sắp xếp và ô tìm kiếm về mặc định.
- [ ] Chip single-select: bấm một chip thì chip cũ bỏ `aria-pressed`. Nhãn "Đang lọc" đúng. Bấm `Tất cả` reset.
- [ ] Bấm thẻ Không gian sống chỉ lọc đúng `categorySlugs` (khi `livingSpaces` không rỗng).
- [ ] Ranh giới giá: 10 triệu thuộc `10–20 triệu`, không thuộc `3–10 triệu`.
- [ ] Nhãn sắp xếp là "Mặc định", không còn "Mới nhất".
- [ ] `<details>` mở trên desktop và đóng mặc định trên mobile. Đổi kích thước cửa sổ thì trạng thái đồng bộ.
- [ ] Lưới: 2 cột (< 768px), 3 cột (≥ 768px), 4 cột (≥ 1024px).

**Trang chi tiết**
- [ ] Chọn biến thể cập nhật đúng giá, badge giảm giá, badge `Hết hàng`, ảnh chính, thumbnail active và dòng "Đang xem".
- [ ] Biến thể hết hàng: nút Zalo là "Hỏi khi có hàng", chữ `--muted-text`, không có `opacity`, vẫn bấm được.
- [ ] Sản phẩm `out_of_stock` có biến thể `active`: vẫn hiện `Hết hàng` (product thắng).
- [ ] Ảnh lỗi (URL 404): chuyển sang placeholder một lần, không lặp. Đổi biến thể sang ảnh lỗi khác vẫn có fallback.
- [ ] Trang không có biến thể, không có ảnh, không có mô tả: không lỗi, section đúng.
- [ ] Header không sticky trên trang chi tiết (`body.page-product`).

**Thanh CTA (đo thực tế)**
- [ ] Dưới 768px: một `.cta-bar` duy nhất, `position: fixed`. Trong DOM không có nút Gọi hay Zalo thứ hai.
- [ ] Từ 768px: `.cta-bar` là `static`, nằm dưới chọn biến thể.
- [ ] **375px:** giá, dòng "Đang xem" và hai nút 44px nằm gọn. **Ghi chiều cao đo được** của `.cta-bar` vào báo cáo.
- [ ] Thanh CTA không che footer hay bảng thông số. `body.page-product` có `padding-bottom: var(--cta-h)`.
- [ ] Toast không đè thanh CTA.
- [ ] Safari iOS và Zalo in-app (Android và iOS): thanh CTA đúng vị trí nhờ `env(safe-area-inset-bottom)`.
- [ ] Hotline hoặc Zalo trống: nút đó ẩn. Cả hai trống: `.cta-bar` ẩn.

**Liên hệ và chia sẻ**
- [ ] Gọi điện dùng `tel:+84386407120`, hiển thị `0386 407 120`.
- [ ] Zalo mở `https://zalo.me/0386407120`.
- [ ] Chia sẻ: có `navigator.share` thì dùng; không có thì copy và hiện toast đúng ("Đã sao chép liên kết" hoặc "Không thể sao chép liên kết"). Toast có `role="status"`.

**Trợ năng**
- [ ] `aria-pressed` đúng trên chip, nút biến thể, thumbnail.
- [ ] `:focus-visible` nhìn thấy được trên chip, nút, CTA, select, ô tìm kiếm.
- [ ] Kiểm tra tương phản bằng script trên các cặp ở mục 4.1 và lớp phủ hero (`--on-primary` trên ảnh trắng nhất với 0.70: 5,52:1).
- [ ] Chữ không dùng `--muted` hoặc `--accent`.

**Hình ảnh**
- [ ] Ảnh hero hiển thị đúng, `alt` đúng, `fetchpriority="high"`, không lazy. Không có ảnh thì nền `--secondary` và chữ `--primary`.
- [ ] `og:image` của trang chủ là `hero-living-room.jpg`. Kiểm tra bằng công cụ debug của Facebook hoặc tương đương, và ghi nhận kết quả với Zalo nếu có thể (A10).
- [ ] `og:image` của sản phẩm chưa có ảnh là `hero-living-room.jpg`.
- [ ] Favicon hiển thị đúng nền `--primary`.
- [ ] Ảnh hero là ảnh mood. Chủ shop đã xem và xác nhận trước khi go-live (Q2).

---

## 10. Câu hỏi mở (cần chủ shop trả lời trước khi go-live)

- **Q1.** Tagline, mô tả, `hero.eyebrow`, `hero.title`, `hero.subtitle`, `hero.ctaLabel` là placeholder trung tính. Chủ shop muốn dùng câu nào? (Spec giữ nguyên, ghi rõ là placeholder.)
- **Q2.** Ảnh phòng khách: chủ shop có quyền sử dụng không? Đây là ảnh mood, không phải ảnh sản phẩm của shop. Chủ shop có chấp nhận phong cách này cho trang chủ không?
- **Q3.** Ảnh hero hiện 1280×720 px, dưới 1600 px ngang. Có bản gốc độ phân giải cao hơn không? Nếu không, chấp nhận 1280 px cho P0.
- **Q4.** Địa chỉ, giờ mở cửa, câu chuyện thương hiệu, cam kết dịch vụ để trống và ẩn. Chủ shop muốn bổ sung khi nào?
- **Q7.** Favicon đổi nền sang `--primary` (quyết định #14). Chủ shop có muốn giữ logo cũ không?

Ghi chú: Q5 (`replaceState` cho biến thể) và Q6 (og:image mặc định) đã được xử lý trong spec: Q5 ghi nhận ở #11b cho P1, không cần hỏi chủ shop. Q6 được giải quyết bằng quyết định #29.

---

## 11. Ghi chú về nguồn bằng chứng

- Mọi khẳng định về mã nguồn trong mục 2 đã đối chiếu với nhánh `feat/wood-furniture-redesign` bằng `sed`, `grep`, `git merge-base`. Số dòng là số dòng hiện tại.
- Tỷ lệ tương phản tính bằng công thức WCAG 2.1 trong Node.js (chạy inline, không lưu vào repo). Với lớp phủ hero, tính trên màu ảnh trắng nhất giả định (trường hợp xấu nhất).
- Kích thước ảnh hero (1280×720, 1.414.209 byte) đọc từ IHDR và kích thước file, không phải từ công cụ xem ảnh. Các chi tiết nội dung ảnh không được xác nhận chi tiết nên không đưa vào spec.
- Các điểm dựa trên kiến thức nền (quy ước og:image, `navigator.share` trong Zalo in-app, hành vi `<details>`) chưa kiểm chứng trên thiết bị thật. Đây là lý do có checklist và giả định A7, A10, A11.
- Chưa chạy `npm run build`, `npm run check`, `npm test`. Đây là bước triển khai, không thuộc phạm vi spec.
