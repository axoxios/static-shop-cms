# Đặc tả thiết kế: Redesign Storefront Nội Thất Gỗ — Xưởng Gỗ Sơn Hải

**Phiên bản:** 1.5 (xử lý review vòng 5, đã đối chiếu mã nguồn)
**Trạng thái:** Chờ duyệt. Chủ shop cần xác nhận nội dung biên tập (tagline, hero, ảnh) trước khi go-live. Chưa có builder check độc lập (xem 8.4).
**Repo:** `static-shop-cms`, căn cứ `main` @ `0398961` (`v0.2.1`, Astro `^7.5.2`, SSG)
**Nhánh triển khai:** `feat/wood-furniture-redesign` (tách từ `0398961`, đã có commit spec `67e5898`)
**Ngày lập:** 20/12/2026 · **Cập nhật:** 20/12/2026 (v1.5)

> Ghi chú: bản nháp gốc ghi `APPROVED` dựa trên các vai trò mô phỏng (Constraint Guardian, User Advocate, Integrator). Đó không phải phê duyệt của chủ shop, nên trạng thái là *Chờ duyệt* từ v1.1 trở đi.

---

## 1. Tóm tắt hiểu biết (Understanding Summary)

- **Sản phẩm:** Thiết kế lại giao diện storefront tĩnh của `static-shop-cms` cho **Xưởng Gỗ Sơn Hải**, phong cách *Modern Natural Furniture, Minimalist Luxury*. Thay thế giao diện mẫu màu cam (`--brand: #ee4d2d`) bằng bảng màu gỗ trung tính.
- **Mục tiêu:** Đặt ảnh sản phẩm và vân gỗ ở trung tâm. Dẫn khách tới liên hệ nhanh qua **Gọi điện / Zalo / Chia sẻ**.
- **Đối tượng:** Khách gia đình tại Việt Nam tìm hiểu mẫu, kích thước, chất liệu và giá trước khi liên hệ. Ưu tiên mobile, gồm cả trình duyệt trong Zalo.
- **Ràng buộc kiến trúc:** Giữ Astro SSG (`output: 'static'`, `trailingSlash: 'always'`) trên Cloudflare Pages. Không sửa `worker/`. Không đổi schema D1 hay `GET /api/build/catalog`. Không thêm npm dependency, không Tailwind. CSS thuần trong `storefront/src/styles/global.css`.
- **Phạm vi P0:** Design system có token đạt WCAG 2.1 AA cho chữ; trang chủ có lọc (chip danh mục, lọc giá, sắp xếp, tìm kiếm, và Không gian sống khi chủ shop điền dữ liệu); trang chi tiết có thanh CTA một thành phần; fallback ảnh bằng bảng gỗ; sửa lỗi empty state do thiếu `[hidden]`; responsive. og:image mặc định là raster khi ảnh đã được duyệt, còn SVG trước đó (xem 5.4).
- **Ngoài phạm vi (YAGNI):** giỏ hàng, thanh toán, phí vận chuyển hay lắp đặt, tài khoản người dùng, đánh giá, wishlist/localStorage, nút copy thông tin biến thể, route `/danh-muc/[slug]/` riêng, tự trích xuất bộ lọc từ `specs`, Tailwind, đồng bộ bộ lọc lên URL.
- **Thông tin kinh doanh đã cung cấp (dùng nguyên văn):**
  - `name`: `Xưởng Gỗ Sơn Hải`
  - `contact.hotlineDisplay`: `0386 407 120`
  - `contact.hotlineTel`: `+84386407120`
  - `contact.zaloUrl`: `https://zalo.me/0386407120`
- **Chưa có, để trống và ẩn:** địa chỉ, giờ mở cửa, câu chuyện thương hiệu, cam kết dịch vụ, tagline và mô tả marketing. Không bịa nội dung cho các mục này.
- **Ảnh hero là ảnh mood, không phải ảnh sản phẩm của shop.** Chưa được chủ shop duyệt. Đây là điều kiện go-live (xem A3, Q2).

---

## 2. Sự thật kỹ thuật đã xác minh (`main` @ `0398961`, nhánh `feat/wood-furniture-redesign`)

Phương pháp: đọc mã nguồn và đối chiếu chuỗi bằng `sed`/`grep` trên nhánh. Số dòng là dòng hiện tại trong file. Chưa chạy `npm run build` hay test. Các mục **⚠** là chỗ bản nháp gốc sai hoặc thiếu so với mã hiện tại.

| # | Khẳng định | Kết quả | Bằng chứng |
|---|---|---|---|
| 1 | Không có npm workspaces; storefront là vanilla CSS, không có icon lib | Đúng. Root `package.json` không có `workspaces`. `storefront/package.json` chỉ có `astro`, `@astrojs/check`, `@astrojs/sitemap`, `typescript`, `vitest` | `package.json`, `storefront/package.json` |
| 2 | Status sản phẩm `active \| out_of_stock \| hidden`; `hidden` bị lọc khi publish | Đúng. Snapshot dùng `WHERE status != 'hidden'` | `worker/src/types.ts:20`, `worker/src/publish.ts:54,92` |
| 3 | Không có `in_stock` boolean | Đúng. Không có `in_stock` trong `worker/src` và `storefront/src` | tìm kiếm chuỗi |
| 4 | `description` là plain text, `white-space: pre-line` | Đúng | `global.css:436-440`, `san-pham/[slug].astro:162` |
| 5 | Snapshot sắp theo `sort_order ASC, updated_at DESC` | Đúng. ⚠ Nhãn "Mới nhất" sai nghĩa. Comparator thực tế sắp `sort_order` rồi `updated_at` (quyết định #6) | `worker/src/publish.ts:93`, `index.astro:92-93` |
| 6 | Giá dẫn xuất tính lúc build | Đúng. `computeProduct()` tính `displayMinPrice`, `maxDiscountPct`, `effectiveOutOfStock`. Product `out_of_stock` thắng biến thể | `storefront/src/lib/catalog.ts:92-123` |
| 7 | Nguyên nhân lỗi empty state | Đúng. `.product-card { display: flex }` (dòng 156) ghi đè `hidden` vì không có `[hidden] { display: none !important }` (grep: không có kết quả). JS đặt `el.hidden` cho card | `global.css:155-157`, `index.astro:98-100` |
| 8 | Env bắt buộc, fail-closed | Đúng. `WORKER_API_URL`, `BUILD_API_KEY` ném lỗi tại `catalog.ts:146-150`. `SITE_URL` ném lỗi tại `BaseLayout.astro:25-27` | các file tương ứng |
| 9 | Snapshot `< 2 MB`, cooldown publish 30 giây | Đúng | `worker/src/publish.ts:13-14` |
| 10 | TypeScript `~5.9.3`, Astro `^7.5.2` | Đúng | `package.json`, `storefront/package.json` |
| 11 | `site.config.ts` chỉ có `name, description, logo, favicon, defaultOgImage, locale` và dùng `as const` | Đúng. Tên hiện tại là `Cửa Hàng Sản Phẩm` (không phải `[Tên thương hiệu]`). ⚠ `as const` ở dòng 14 làm `contact.*` thành literal type (xem #19) | `storefront/src/site.config.ts:8,14` |
| 12 | Meta viewport thiếu `viewport-fit=cover` | Đúng | `BaseLayout.astro:41` |
| 13 | Chữ đang dùng `--muted` | **Vị trí đúng, giá trị sai.** Có 6 selector dùng `var(--muted)` làm màu chữ: `.empty-state` (238), `.breadcrumb` (247), `.price-original` (332), `.variant-label` (353), `.specs-table th` (431), `.site-footer` (457). Giá trị hiện tại `#6b7280` đạt `4.83:1` trên trắng nhưng chỉ `4.43:1` trên nền `--bg` `#f5f5f5`, tức **không đạt** AA cho chữ thường. Breadcrumb và empty-state nằm trên `--bg`. Kết luận: mọi chữ chuyển sang `--muted-text` | `global.css:1-8` (`:root`), các selector nêu trên |
| 14 | Header có link neo `#khong-gian`, `#san-pham`, `#cau-chuyen` | ⚠ Sai với hiện trạng. Header chỉ có logo và ô tìm kiếm. Đây là phần thiết kế mới | `BaseLayout.astro:58-68` |
| 15 | Filter có chips + lọc giá + sort | ⚠ Chỉ có chips danh mục và select sort 3 option. Lọc theo giá và Không gian sống là tính năng mới | `index.astro:10-26` |
| 16 | Thẻ sản phẩm `aspect-ratio 4/3 hoặc 1/1` | ⚠ Hiện là `1/1`. Chốt `1/1` (quyết định #7) | `global.css:172-177` |
| 17 | Trang chi tiết có `onerror`, sticky CTA | ⚠ Chưa có. **Cả `ProductCard.astro:13` lẫn ảnh chính `san-pham/[slug].astro:59-68` đều không có `onerror`.** Không có thanh CTA đáy. Chỉ có `ShareButton` | `ProductCard.astro:13`, `san-pham/[slug].astro:59-68` |
| 18 | Chưa có `hero-living-room.png` | Đúng. `storefront/public/` chỉ có `favicon.svg` và `placeholder-product.svg` | liệt kê thư mục |
| 19 | Danh sách màu hard-code | Đúng và còn nhiều hơn bản nháp. Xem bảng 4.3 | `global.css` |
| 20 | Xung đột với `engineering-hardening` | ⚠ **Đã merge một phần.** `0c436dc`, `eba98bc`, `d60a67e` đều là tổ tiên của `origin/main` và của `HEAD` (đã kiểm bằng `git merge-base --is-ancestor`). Thuộc tính ảnh có trên `ProductCard.astro:13` (`width`/`height`/`loading`/`decoding`, không có `fetchpriority`) và `san-pham/[slug].astro:60-68` (`width`/`height`/`fetchpriority`/`decoding`). Plan `docs/superpowers/plans/2026-12-19-engineering-hardening.md` có 87 dòng bước `- [ ]` và 88 lần khớp `- [ ]` (dòng 3 là câu hướng dẫn, #80), 0 `- [x]`. Xem 8.3 | `git merge-base`, plan, file tương ứng |
| 21 | Favicon và placeholder dùng bảng màu cũ | Đúng. `favicon.svg` có fill `#ee4d2d`. `placeholder-product.svg` dùng slate | `storefront/public/*.svg` |
| 22 | `defaultOgImage` là ảnh SVG | Đúng. Giá trị hiện tại là `'/placeholder-product.svg'`. Đổi sang raster khi ảnh hero được duyệt (quyết định #13, điều chỉnh ở #47) | `site.config.ts:12`, `BaseLayout.astro:18,31-34` |
| 23 | `DECISIONS.md` N1–N8 là ràng buộc | Đúng. Thiết kế này tuân thủ N1, N2, N7, N8. N6 được xử lý ở quyết định #12 | `DECISIONS.md:22-29` |
| 24 | Chia sẻ: Web Share → clipboard | **Đã có trong code.** `ShareButton.astro` thử `navigator.share`, rồi `navigator.clipboard`, rồi `execCommand('copy')`. Toast hiện 2,5 giây. Spec giữ luồng này | `ShareButton.astro:40-66` |
| 25 | `404.astro` dùng `.btn-primary` | ⚠ **Reviewer nhận định sai.** `404.astro:9` dùng `class="share-btn"`, không có `.btn-primary` ở đâu trong `storefront/src`. Spec định nghĩa `.btn-primary` mới và chuyển 404 sang (quyết định #36) | `404.astro:9`, grep `btn-primary` (không có kết quả) |
| 26 | Hiện trạng trang chi tiết và footer | `<body>` không có class (`BaseLayout.astro:57`). `.site-header` sticky (`global.css:30`). Toast `position: fixed; bottom: 20px` (`global.css:443-444`). Footer chỉ có copyright (`BaseLayout.astro:76-78`), cỡ chữ 12px (`global.css:458`) | các dòng nêu trên |
| 27 | Lệnh kiểm tra có sẵn | `storefront/`: `npm run check` (`astro check`), `npm test` (`vitest run`). Root: `npm run lint` (`eslint .`), `npm run format:check`. CI chạy cả hai ở job `lint`. Tồn tại `.prettierrc.json` và `.prettierignore` | `storefront/package.json:10-11`, `package.json:10,13`, `.github/workflows/ci.yml:19-20` |
| 28 | Logic lọc hiện nằm trong `<script>` của trang, không test được | Đúng. `applyFilters` nằm trong `index.astro`. Chỉ có `catalog.test.ts` (11 test), `env.test.ts`, `robots.test.ts` | `index.astro:72-107`, `storefront/src/lib/*.test.ts`, `storefront/vitest.config.ts` (environment `node`) |
| 29 | Catalog fetch lỗi phía client | Đúng. Khi `catalog.json` lỗi, `applyFilters` return sớm (`!catalogLoaded`), chip/tìm kiếm/sắp xếp không làm gì, không báo lỗi | `index.astro:74` (early return), `index.astro:120-132` (fetch và catch) |

**Bằng chứng về ảnh hero** (đọc trực tiếp từ file nguồn, không phải từ mô tả của công cụ xem ảnh):
- Nguồn: file PNG tạm nằm ngoài repo (`C:\Users\dev\AppData\Local\Temp\claude\...\images\1.png`). Chưa có trong `storefront/public/`.
- Kích thước thực tế: **1280 × 720 px** (đọc từ IHDR), dung lượng **1.414.209 byte** (~1,4 MB), định dạng PNG.
- Nội dung đã xác nhận bằng mắt: phòng khách cổ điển, sofa nhung, lò sưởi đá cẩm thạch, cửa sổ khung gỗ, không có người.
- **Không đưa vào spec** các chi tiết chưa được xác nhận (ví dụ gương, thảm hoa văn, số lượng cửa sổ, bàn và ghế cụ thể).

---

## 3. Giả định (Assumptions)

- **A1.** Catalog quy mô nhỏ (`< 50` sản phẩm). Render toàn bộ lưới trên `/` cùng `/catalog.json` cho lọc phía client, giữ tốc độ và HTML nhẹ.
- **A2.** Tagline, `description`, `hero.eyebrow`, `hero.title`, `hero.subtitle`, `hero.ctaLabel` là placeholder trung tính. Chủ shop phải xác nhận trước khi go-live. Mục `brandStory` chưa có nội dung nên ẩn.
- **A3.** Ảnh phòng khách do người dùng cung cấp và họ có quyền sử dụng (xem Q2). Đây là **ảnh mood**, không phải ảnh sản phẩm của shop. **Chưa được chủ shop duyệt.** Go-live cần Q2 được trả lời. Nếu chưa, P0 ship với `hero.title: ''` và `hero.image: ''`: hero không render (5.2, #56).
- **A4.** Dữ liệu minh họa trong demo chỉ để kiểm thử giao diện, không phải dữ liệu sản phẩm thật từ API.
- **A5.** Đổi giá hoặc trạng thái trong CMS chỉ lên website sau khi chủ shop bấm Xuất bản (Worker kích hoạt Cloudflare Pages Deploy Hook). Đây là hệ quả của SSG.
- **A6.** (v1.4, #66) Ảnh hero giữ PNG gốc 1280×720. **Không** nén JPEG, **không** resize, **không** upscale. Không có công cụ nén được chỉ định và không thêm dependency. Dung lượng PNG (~1,4 MB) là rủi ro hiệu năng đã ghi nhận; giảm dung lượng là việc riêng, cần công cụ được chỉ định.
- **A7.** Trình duyệt trong Zalo in-app thường không có `navigator.share`, nên Chia sẻ rơi về clipboard. **Chưa kiểm chứng trên thiết bị thật.**
- **A8.** Không có Admin UI để sửa thông tin shop (theo N1). Mọi thay đổi `site.config.ts` đi qua deploy lại Pages.
- **A9.** Thẻ sản phẩm và gallery dùng tỷ lệ `1:1`. Ảnh gốc không vuông được `object-fit: cover` cắt giữa.
- **A10.** Zalo và Facebook đọc được og:image là JPG/PNG (khuyến nghị kiến thức nền, **chưa kiểm chứng** bằng công cụ debug). Ảnh `coverUrl` của sản phẩm có thể là định dạng khác; spec chỉ fallback khi là placeholder, không kiểm định dạng.
- **A11.** Hành vi `<details>`, `matchMedia`, `ResizeObserver` và `env(safe-area-inset-*)` trên trình duyệt Zalo in-app chưa kiểm chứng trên thiết bị thật.
- **A12.** (v1.3) Trước khi Q2 được duyệt, og:image mặc định là `/placeholder-product.svg` (đúng như hiện tại). Đây là SVG, không phải raster như v1.2 nêu. Trade-off: Zalo/Facebook có thể hiển thị kém hơn khi chia sẻ trang chủ. Chấp nhận cho P0, xem #47.

---

## 4. Design System & Bảng màu (đã hiệu chỉnh WCAG 2.1 AA)

### 4.1. CSS Custom Properties (`storefront/src/styles/global.css`)

Tỷ lệ tương phản dưới đây được tính bằng công thức WCAG 2.1 bằng một script inline (không lưu vào repo, không thêm dependency). Với lớp phủ hero, tính bằng alpha composite trên nền trắng `#FFFFFF` (trường hợp xấu nhất). Ngưỡng cho chữ thường là 4.5:1, cho thành phần UI là 3:1.

| Token | Mã màu | Vai trò | Tương phản đã kiểm chứng |
|---|---|---|---|
| `--bg` | `#FAF9F6` | Nền trang chính | — |
| `--surface` | `#FFFFFF` | Nền thẻ sản phẩm, control, bề mặt nổi | — |
| `--secondary` | `#E9E3D8` | Nền phụ (fallback hero, box thông số, badge, variant đang chọn) | — |
| `--border` | `#E5E1D9` | Đường phân cách, viền mảnh trang trí. **Không** dùng cho viền control | — |
| `--primary` | `#292820` | Nút CTA chính, tiêu đề, giá | `14.06:1` trên `--bg` (PASS) |
| `--on-primary` | `#FFFFFF` | Chữ đặt trên nền `--primary` hoặc trên overlay tối | `14.80:1` trên `--primary` (PASS) |
| `--text` | `#333333` | Nội dung chính | `12.00:1` trên `--bg`, `9.89:1` trên `--secondary` (PASS) |
| `--accent` | `#A47B52` | Điểm nhấn gỗ, **chỉ** trang trí (xem 4.3). Không dùng cho chữ | `3.60:1` trên `--bg` (FAIL chữ) |
| `--accent-text` | `#7A5634` | Điểm nhấn gỗ cho chữ nhỏ, link hover trên nền sáng | `6.22:1` trên `--bg`, `6.55:1` trên `--surface` (PASS) |
| `--muted` | `#858178` | **Chỉ viền control** (ô tìm kiếm, chip, nút biến thể, select) để nhận diện là nút. Không dùng làm màu chữ hay icon có nghĩa | `3.69:1` trên `--bg` (đạt 3:1 cho thành phần UI, không đạt chữ) |
| `--muted-text` | `#635F57` | Thông tin phụ: breadcrumb, nhãn, chú thích, giá gạch, footer, th của bảng thông số, empty-state | `6.03:1` trên `--bg`, `6.35:1` trên `--surface`, `4.98:1` trên `--secondary` (PASS) |
| `--hero-overlay` | `rgba(41,40,32,0.70)` | Lớp phủ tối trên ảnh hero (xem 6.1) | `--on-primary` trên nền trắng đã composite: khoảng `5,5:1` (PASS, ngưỡng 4,5:1). Với `0.65`: khoảng `4,7:1` (vẫn PASS, biên mỏng) |

Đã bỏ `--accent-text-alt` và `--muted-text-alt` (v1.3): không có chỗ nào trong spec dùng, theo nguyên tắc YAGNI (quyết định #52). Nếu cần chữ trên `--secondary`, dùng `--muted-text` (4.98:1, đạt) hoặc `--accent-text` (cần đo lại).

Lưu ý về giá: bản cũ dùng `--brand` (`#ee4d2d`) cho giá, tương phản `3.66:1` trên trắng. Giá mới dùng `--primary` với weight 600, đạt AA.

### 4.2. Quy tắc nền tảng (đặt đầu `global.css`, đúng thứ tự)

1. `[hidden] { display: none !important; }`. Đây là fix gốc cho lỗi empty state (mục 2, dòng 7). `!important` đủ để thắng mọi rule `display` khác, không cần đặt đầu file.
2. `:root { ...tokens... }`, gồm `--radius: 8px`, `--header-h: 0px` (JS cập nhật, xem dưới), `--cta-h: 0px` (JS cập nhật, xem 6.2), và thang khoảng cách (4.4).
   - **`--header-h` (v1.3):** JS đo `offsetHeight` của `.site-header` bằng `ResizeObserver` và ghi vào `--header-h` trên `document.documentElement`. Cùng cơ chế với `--cta-h`. Lý do: header có ô tìm kiếm full-width dưới 540px (`global.css:69-74`), nên chiều cao thay đổi theo breakpoint. Không chọn cách "không sticky dưới 768px" vì khách mobile cần tìm kiếm luôn sẵn (quyết định #40).
   - **Bố cục header ở 375px:** hàng 1 là logo (28px) và tên thương hiệu (18px, mục 4.4), không cắt; hàng 2 là ô tìm kiếm full-width, cao 36px, cách hàng 1 bằng 10px. Padding `12px 16px`. Tổng cao khoảng 100px, JS ghi giá trị thực.
3. `*`, `body`, `[id] { scroll-margin-top: var(--header-h); }`.
4. `@media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }`. Không đặt `scroll-behavior` ngoài media này.
5. `:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }` áp dụng cho chip, nút, link, select, ô tìm kiếm.

### 4.3. Bảng map màu hard-code sang token

Mọi màu hard-code trong `global.css` hiện tại phải được thay bằng token. Không dùng hex lẻ ngoài khối `:root` trong CSS. Ngoại lệ duy nhất là file SVG `placeholder-product.svg`, vì đó là file ảnh, không phải CSS.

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
| `#fff` | chip nền (112), chip active chữ (124), sort-select nền (133), variant-btn nền (365), share-btn nền (391), badge-oos chữ (203), site-header chữ (34), price-badge chữ (339) | Nền control: `--surface`. Chữ trên nền tối: `--on-primary` |
| `--muted: #6b7280` (bản cũ, dòng 8) | `.empty-state` (238), `.breadcrumb` (247), `.price-original` (332), `.variant-label` (353), `.specs-table th` (431), `.site-footer` (457) | Chữ: `--muted-text`. Viền control: `--muted` |
| `--bg: #f5f5f5`, `--border: #e5e7eb` | `:root` (dòng 4, 6) | `--bg: #FAF9F6`, `--border: #E5E1D9` |
| `rgba(0,0,0,0.08)` shadow | `.site-header` (35), `.product-card:hover` (169) | `rgba(41,40,32,0.08)` (bóng ấm, cùng tông `--primary`) |

Quy định áp dụng khi triển khai:

- Badge giảm giá: nền `--primary`, chữ `--on-primary` (ưu tiên độ tương phản).
- Viền control (ô tìm kiếm, chip, nút biến thể, select) dùng `--muted` (3,69:1). Viền 3:1 đủ để nhận diện thành phần UI theo WCAG 1.4.11. Không dùng `--muted` cho chữ hoặc icon có nghĩa.
- Biến thể đã chọn: viền `--primary`, nền `--secondary`, chữ `--primary` weight 600.
- **Accent (`--accent`)** chỉ dùng cho ba chỗ trang trí: (1) đường kẻ 2px dưới H2 section; (2) đường kẻ 24px trước eyebrow của hero (mục 6.1); (3) biểu tượng trong `placeholder-product.svg`. Eyebrow chữ dùng `--on-primary` vì nằm trên overlay tối (không dùng `--accent-text`, vì `#7A5634` trên ảnh tối không đọc được).

### 4.4. Typography, khoảng cách & bo góc

- **Font stack (zero dependency):**
  - Tiêu đề (`--font-serif`): `Georgia, 'Times New Roman', 'Noto Serif', serif`. Kiểm tra hiển thị dấu tiếng Việt trên Android, iOS và Windows.
  - Nội dung và giá (`--font-sans`): `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`.
- **Thang cỡ chữ (8 cỡ, v1.3; v1.2 ghi 7 cỡ, xem #43):**

| Cỡ | Dùng cho |
|---|---|
| 12px | Badge (`.badge-discount`, `.badge-oos`), tối thiểu |
| 14px | Nhãn, breadcrumb, chú thích, chip, nút phụ, footer, tên thẻ sản phẩm (weight 600), hậu tố biến thể |
| 16px | Nội dung, mô tả sản phẩm (line-height 1.65), giá trên thẻ sản phẩm (weight 600), H2 của `.section-card` không dùng (xem 22px) |
| 18px | Tên thương hiệu trên header (`.brand-link`, `global.css:53`, weight 700). Chỉ dùng cho chỗ này |
| 22px | H2 section (`.section-card h2`, thay cho 16px hiện tại); tên sản phẩm trên mobile |
| 24px | Giá hiện tại trên trang chi tiết (mobile và desktop, weight 600) |
| 28px | H1 hero trên mobile; tên sản phẩm trên desktop |
| 40px | H1 hero trên desktop |

**Ánh xạ cỡ cũ sang thang (v1.4, #69):** `13px` → `14px` (`.chip`, `.sort-select`, `.breadcrumb`, `.variant-label`, `.variant-btn`, `.toast`); `15px` → `16px` (`.card-price`); `15px` → `14px` (`.price-original`, giá gạch là thông tin phụ); `12px` → `14px` (`.site-footer`, khớp mục 6.1 mục 7). Không dùng 13px vì 14px là cỡ nhãn tối thiểu cho chữ tương tác.

- **Thang khoảng cách:** `--space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-5: 24px; --space-6: 32px`.
- **Bo góc:** một giá trị `--radius: 8px` cho mọi control và thẻ (chip, nút, ô tìm kiếm, select, thẻ, toast). Không dùng pill.
- **Line-height:** `>= 1.5` cho nội dung, `>= 1.25` cho tiêu đề để không cắt dấu tiếng Việt chồng (`ắ`, `ề`, `ữ`, `ợ`).
- **Giá tiền:** `font-variant-numeric: tabular-nums; font-weight: 600; color: var(--primary)`. Không dùng màu nhấn cho giá.
- **Touch target:** chip, nút biến thể, nút CTA, `summary` và `select` của bộ lọc có `min-height: 44px` trên mobile (#71).
- **Safe-area ngang (v1.3, mở rộng v1.4):** `.page-wrap`, `.header-inner`, `.site-footer` và `.cta-bar` dùng `padding-left: max(16px, env(safe-area-inset-left))` và `padding-right: max(16px, env(safe-area-inset-right))` (quyết định #50, #70). Cần `viewport-fit=cover` (mục 6.0).

### 4.5. Ảnh, favicon và placeholder

- **Placeholder SVG** (`storefront/public/placeholder-product.svg`): đổi sang bảng gỗ.
  - Nền `#E9E3D8` (`--secondary`).
  - Khung và biểu tượng: `#D8CDBA` và `#A47B52` (trang trí).
  - Chữ "Chưa có ảnh sản phẩm": `#59554E`. Đo `5.80:1` trên `#E9E3D8`, nhưng đây là file SVG nên không có token; ghi hex trực tiếp.
  - Không dùng slate `#64748b` như hiện tại.
- **Favicon** (`storefront/public/favicon.svg`): đổi nền từ `#ee4d2d` sang `--primary` `#292820`, giữ glyph trắng. Đây là thay đổi nhỏ do spec này đề xuất (quyết định #14).
- **Ảnh hero** (`storefront/public/hero-living-room.png`): xem 5.4 và 6.1. Trước khi chủ shop duyệt, lưu bản PNG gốc vào `docs/assets-src/` (không nằm trong `public/`, không được deploy) hoặc nhận lại bản gốc từ chủ shop. Không chép trực tiếp từ thư mục Temp và không tạo ảnh mới (#66). Chỉ copy vào `storefront/public/` khi Q2 được duyệt (xem 5.1 và #47).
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
  tagline: '', // để trống, ẩn. Chủ shop cung cấp (Q1)
  description: 'Xưởng Gỗ Sơn Hải', // meta description tạm bằng tên shop, chờ Q1 để thay bằng mô tả thật
  logo: '/favicon.svg',
  favicon: '/favicon.svg',
  defaultOgImage: '/placeholder-product.svg', // P0: SVG. Đổi sang '/hero-living-room.png' khi Q2 được duyệt (xem 5.4)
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
    eyebrow: '', // để trống thì ẩn eyebrow. Chủ shop cung cấp (Q1)
    title: '', // để trống và image rỗng thì không render hero. H1 trang chủ là siteConfig.name (#56). Chủ shop cung cấp (Q1)
    subtitle: '', // để trống thì ẩn
    ctaLabel: '', // để trống thì ẩn nút CTA của hero
    image: '', // P0 mặc định rỗng. Điền '/hero-living-room.png' sau khi Q2 được duyệt (xem 5.2)
    imageAlt: 'Phòng khách với sofa nhung, lò sưởi đá cẩm thạch và cửa sổ khung gỗ',
  },
  livingSpaces: [], // rỗng thì ẩn section và link nav #khong-gian (P0, xem 5.3)
  brandStory: {
    title: 'Triết lý thiết kế',
    body: '', // để trống thì ẩn section
  },
  commitments: [], // mảng rỗng thì ẩn section
};
```

Ghi chú về nội dung placeholder (v1.3): v1.2 điền sẵn tagline, mô tả, eyebrow, tiêu đề, phụ đề, nhãn CTA của hero. Các câu đó là nội dung marketing do spec tự viết, vi phạm nguyên tắc "không bịa slogan". v1.3 để trống các trường này, và hero chỉ hiển thị phần có dữ liệu. Chủ shop điền khi cung cấp (Q1). Đây là quyết định #53.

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
| Tagline | `tagline` rỗng thì ẩn. `description` (meta) luôn có giá trị, tạm là tên shop (Q1) |
| Hero: eyebrow, phụ đề, nút CTA | từng phần tử có giá trị mới render. Toàn bộ hero chỉ render khi `hero.title` hoặc `hero.image` có giá trị (#56) |
| H1 trang chủ | `hero.title` nếu có, nếu không là `siteConfig.name`. Trang chủ luôn có đúng một H1 (#56) |
| Ảnh hero và nền | có `hero.image`: `<img>` tuyệt đối. Không có ảnh nhưng có `hero.title`: nền `--secondary`, chữ `--primary`, không overlay, không `--on-primary`. Không có cả hai: không render hero (P0, #56) |

Nguyên tắc: không bao giờ hiển thị thông tin liên hệ hay chính sách giả.

### 5.3. Quy tắc `livingSpaces`

- `categorySlugs` ánh xạ tới `categories[].slug` từ API **lúc build** (trong `index.astro`). Lúc build sinh `data-category-ids` là danh sách `category.id` tương ứng, gắn trên thẻ Không gian sống (mục 6.1). Không đổi schema API.
- Slug không tồn tại hoặc không có sản phẩm: `console.warn` lúc build, bỏ slug đó. Thẻ ẩn nếu sau lọc không còn sản phẩm nào.
- Bấm thẻ Không gian sống: đặt `activeFilter = { mode: 'space', spaceId, categoryIds }` (mục 6.1, state). Không chip nào sáng. Hiện nhãn "Đang lọc: {tên không gian}" kèm nút xóa. Bấm chip danh mục sẽ thay thế bằng `{ mode: 'category' }`. Bấm "Tất cả" reset về `{ mode: 'all' }`.
- **P0 ship với `livingSpaces: []`**: section Không gian sống **chưa hiển thị** cho đến khi chủ shop điền nội dung. Đường code này (lọc theo nhiều danh mục, `mode: 'space'`) vẫn được test qua `filter.test.ts` (mục 6.1, mục 9), nên không bị bỏ sót khi bật lại.

### 5.4. Ảnh OG và favicon

- **P0:** `defaultOgImage` = `/placeholder-product.svg` (xem A12). Không dùng ảnh mood làm og:image mặc định khi chưa được duyệt.
- **Sau khi Q2 được duyệt:** đổi `defaultOgImage` sang `/hero-living-room.png`: raster, 1280×720 (16:9), dùng nguyên, không cắt, không upscale. Không dùng khuyến nghị 1200×630 để tránh tạo ảnh mới (#72).
- Trang chi tiết sản phẩm: `ogImage = product.coverUrl === PLACEHOLDER_IMAGE ? siteConfig.defaultOgImage : product.coverUrl` (`PLACEHOLDER_IMAGE` tại `catalog.ts:72`; `coverUrl` gán `PLACEHOLDER_IMAGE` tại `catalog.ts:94`). Khi sản phẩm chưa có ảnh, og:image rơi về `defaultOgImage`. Hiện trạng: `[slug].astro:41` đang truyền `ogImage={product.coverUrl}` và không có điều kiện này (quyết định #29).
- Favicon: đổi nền theo quyết định #14.

---

## 6. Kiến trúc trang & Luồng dữ liệu

### 6.0. Quy tắc nền tảng chung

- `global.css` mở đầu bằng `[hidden] { display: none !important; }` (mục 4.2).
- `BaseLayout.astro`:
  - Meta viewport đổi thành `width=device-width, initial-scale=1.0, viewport-fit=cover`. Thiếu `viewport-fit=cover` thì `env(safe-area-inset-bottom)` và `env(safe-area-inset-*)` không có tác dụng (`BaseLayout.astro:41`).
  - **Thêm prop `pageClass?: string`** và gắn vào `<body class={pageClass}>` (hiện `BaseLayout.astro:57` không có class). Trang chi tiết truyền `pageClass="page-product"`. Đây là thay đổi cần làm, quyết định #24.
  - Footer hiển thị nội dung theo mục 6.1 (7). Cỡ chữ 14px.
  - Không đổi `showSearch` mặc định (`false`). Trang chi tiết không có ô tìm kiếm.
  - Script nhỏ trong `<head>` phải là `<script is:inline>document.documentElement.classList.add('js')</script>` (#74). Không dùng `<script>` thường: Astro gom nó thành module defer, chạy sau khi parse, nên class `js` có thể đến sau lần render đầu. Kiểm chứng ở mục 9.
- Giữ nguyên các thuộc tính đã có trên `main` (kế hoạch hardening yêu cầu, xem 8.3):
  - `width`, `height`, `decoding="async"` trên mọi ảnh.
  - `fetchpriority="high"` trên ảnh chính (ảnh hero và ảnh gallery chính).
  - `loading="lazy"` trên thumbnail và thẻ sản phẩm (không lazy trên hero).
  - Giá trị khớp `scripts/ci-assert.mjs` (dòng 69, 78): `width="840"`, `height="840"`, `fetchpriority="high"`, `decoding="async"`, `width="400"`, `height="400"`, `loading="lazy"`.
- Sticky: header chỉ sticky trên trang chủ. Trang chi tiết dùng `body.page-product .site-header { position: static; }` và `body.page-product { --header-h: 0px; }` (#67).
- Anchor: `<section id="san-pham">` là đích của nút cuộn và link nav. `[id] { scroll-margin-top: var(--header-h) }` (4.2) để tiêu đề không bị header che.

### 6.1. Trang chủ & Khám phá danh mục (`/`)

1. **Announcement Bar:** chỉ render khi `siteConfig.announcement !== ''`.
2. **Header:** logo và tên `Xưởng Gỗ Sơn Hải`, ô tìm kiếm tiếng Việt không dấu (chuẩn hoá NFD, bỏ dấu, `đ → d`, không phân biệt hoa thường). Link neo chỉ hiện khi section tương ứng được render: `#khong-gian` (khi có `livingSpaces`), `#san-pham` (luôn có), `#cau-chuyen` (khi có `brandStory.body`). Tìm kiếm theo tên sản phẩm. Chiều cao header đo bằng `ResizeObserver` vào `--header-h` (4.2, quyết định #40). Bố cục 375px ghi ở 4.2.
3. **Hero** (render khi `hero.title` hoặc `hero.image` có giá trị. Với P0 mặc định cả hai rỗng, hero không render, #56):
   - Khung `.hero { position: relative; aspect-ratio: 16 / 9; }` (từ 768px). Dưới 768px dùng `aspect-ratio: 4 / 3` để chữ và nút vừa ở 375px. Chiều cao cố định nên không CLS. Thẻ `<img>` **tuyệt đối** trong `.hero` (`position: absolute; inset: 0; object-fit: cover; width: 100%; height: 100%`), không dùng CSS `background-image`. Thuộc tính: `src={siteConfig.hero.image}` (nguồn duy nhất, #75), `alt` lấy từ `hero.imageAlt`, `width="1280" height="720"`, `fetchpriority="high"`, `decoding="async"`. **Không lazy** (hero là phần tử LCP). Đường dẫn ảnh hero chỉ khai báo trong `site.config.ts` (`hero.image`); template không chứa tên file.
   - Lớp phủ `var(--hero-overlay)` (`rgba(41,40,32,0.70)`) bên trên ảnh, dưới chữ. Chữ dùng `--on-primary`. Eyebrow có đường kẻ 24px `--accent` phía trước, không dùng `--accent-text`.
   - Lý do 0.70 thay vì 0.65: tính trên nền trắng đã composite (trường hợp xấu nhất), `--on-primary` đạt khoảng `5,5:1` với 0.70 và khoảng `4,7:1` với 0.65. Cả hai đều đạt AA 4,5:1. Chọn 0.70 để có biên an toàn. Quyết định #20, #55 (v1.4 sửa: v1.3 ghi 0.65 không đạt AA, sai).
   - H1: 28px mobile, 40px desktop. Nút CTA dùng `.btn-primary--inverse` (mục 6.3): nền `--surface`, chữ `--primary` (`14.80:1`). Nút cuộn tới `#san-pham`. Không có nút CTA khi `ctaLabel` rỗng. Focus trên hero dùng `--on-primary`, không dùng `--primary` (#60).
   - Ảnh này là **ảnh mood** chưa được duyệt (A3). Rủi ro thẩm mĩ cần chủ shop xem lại (Q2). Go-live cần Q2.
   - Độ phân giải: ảnh 1280×720 px, nhỏ hơn 1600 px ngang. Trên màn hình retina (2x) ảnh sẽ mờ. Nếu chủ shop có bản gốc tối thiểu 1600 px ngang, thay vào (Q3). P0 chấp nhận 1280 px, không upscale, giữ PNG gốc (#66).
   - Fallback khi `hero.image` rỗng nhưng `hero.title` có: nền `--secondary`, chữ `--primary` (không overlay, không `--on-primary`). Quyết định #20. Khi cả `hero.title` và `hero.image` rỗng (P0 mặc định): không render hero. H1 trang chủ là `siteConfig.name`, đặt ở đầu `<section id="san-pham">`, cỡ 28px, không bịa nội dung (#56).
4. **Không gian sống (`#khong-gian`):** render từ `siteConfig.livingSpaces` sau khi lọc theo `category.slug` có sản phẩm lúc build (mục 5.3). Mỗi thẻ có `data-category-ids="id1 id2 ..."` (danh sách `category.id`). Bấm thẻ: đặt `activeFilter = { mode: 'space', spaceId, categoryIds }`, hiện nhãn "Đang lọc: {tên không gian}" kèm nút xóa, cuộn tới `#san-pham`. Thẻ rỗng (hết sản phẩm) bị ẩn ở build.
5. **Khu vực sản phẩm (`<section id="san-pham">`):** một DOM duy nhất cho mỗi control. Không có hai `#sort-select`.

   - **State bộ lọc (v1.3, quyết định #39).** Một state duy nhất, không có thành phần nào giữ trạng thái riêng:

     ```ts
     type ActiveFilter =
       | { mode: 'all' }
       | { mode: 'category'; categoryId: string }
       | { mode: 'space'; spaceId: string; categoryIds: string[] };
     ```

     - Chip **Tất cả** sáng khi `mode === 'all'`.
     - Chip danh mục X sáng khi `mode === 'category' && categoryId === X`.
     - Khi `mode === 'space'` không có chip nào sáng (`aria-pressed="false"` ở mọi chip).
     - Bấm chip danh mục: `{ mode: 'category', categoryId }`. Bấm "Tất cả": `{ mode: 'all' }`. Bấm thẻ Không gian sống: `{ mode: 'space', ... }`. Mỗi lần chỉ thay thế state, không cộng dồn.
     - Nhãn "Đang lọc: {tên}" hiện khi `mode !== 'all'`, kèm nút xóa đưa về `{ mode: 'all' }`. Với `mode: 'category'`, tên là tên danh mục. Với `mode: 'space'`, tên là `title` của không gian.
     - `activeFilter` là độc lập với `#price-select`, `#sort-select` và ô tìm kiếm. Các điều kiện này kết hợp với nhau (AND).

   - **Chips danh mục:** lấy từ `categories` API, cộng chip `Tất cả` ở đầu. Chỉ hiện danh mục có ít nhất một sản phẩm (quyết định #49). Mỗi chip có `aria-pressed` theo state trên. **Một hàng cuộn ngang** trên mọi kích thước: `.chips { flex-wrap: nowrap; overflow-x: auto; padding: 4px; }` (hiện `flex-wrap: wrap` tại `global.css:104-108`). Mỗi `.chip` có `flex: 0 0 auto; white-space: nowrap;`. Padding 4px để outline focus không bị `overflow-x` cắt. Chips nằm **ngoài** `<details>`, luôn hiển thị. Quyết định #25.
   - **Nhãn bộ lọc:** như mô tả trong state ở trên.
   - **`<details class="filter-details">` "Lọc và sắp xếp"** chứa hai select:
     - Lọc giá: select `#price-select` với các option:
       - `Tất cả`
       - `Dưới 3 triệu`: `[0, 3.000.000)`
       - `3–10 triệu`: `[3.000.000, 10.000.000)`
       - `10–20 triệu`: `[10.000.000, 20.000.000)`
       - `Từ 20 triệu`: `[20.000.000, ∞)`
       - Khoảng là **nửa mở** `[min, max)`. Ví dụ 10 triệu thuộc `10–20 triệu`. Lọc theo `displayMinPrice` (giá "Giá từ").
     - Sắp xếp: select `#sort-select` với các option `Mặc định` (`sort_order` rồi `updated_at` giảm dần, mặc định), `Giá thấp → cao`, `Giá cao → thấp`. Nhãn "Mới nhất" bị bỏ (quyết định #6).
     - Cả hai select dùng `aria-label` riêng.
     - **Tóm tắt có đếm (v1.3):** `<summary>` mặc định là "Lọc và sắp xếp". JS ghi thêm số bộ lọc đang bật: `(N)`, với `N = (mode !== 'all' ? 1 : 0) + (price !== 'all' ? 1 : 0) + (sort !== 'default' ? 1 : 0)`. Ví dụ "Lọc và sắp xếp (1)". Nhờ vậy người dùng thấy có bộ lọc đang bật khi thu gọn (quyết định #42).
   - **Trạng thái mở (v1.3, quyết định #42):** `<details>` có thuộc tính `open` trong HTML, để không có JS vẫn thấy bộ lọc. Script đặt trạng thái theo kích thước màn hình:

     ```ts
     const filterDetails = document.querySelector<HTMLDetailsElement>('.filter-details');
     if (!filterDetails) return;
     const mq = window.matchMedia('(min-width: 768px)');
     const sync = () => { filterDetails.open = mq.matches; };
     sync();
     mq.addEventListener('change', sync);
     ```

     Đánh đổi (ghi rõ): trên mobile, khối lọc hiện mở trong khoảng thời gian trước khi script chạy, rồi tự thu gọn. Đây là một nháy layout ngắn. Chấp nhận, vì nếu bỏ `open` thì người dùng không có JS (hoặc JS chậm trên Zalo in-app) sẽ không thấy bộ lọc trên mobile. Trình duyệt không hỗ trợ `addEventListener` trên `MediaQueryList` (rất cũ) ngoài phạm vi P0 (quyết định #27).
   - **Desktop (≥768px) (v1.3):** `.filter-details { display: contents; }` và `.filter-details > summary { display: none; }`. Khi đó `<details>` không tạo hộp riêng, hai select nằm cùng hàng với chip trong `.filter-bar` (flex, wrap). Script luôn đặt `open` = true trên desktop, nên nội dung hiển thị. Cần kiểm trên Chrome và Safari.
   - **Lưới sản phẩm:** 2 cột dưới 768px, **3 cột** từ 768px, **4 cột** từ 1024px. Thay đổi so với hiện tại (2 → 4 → 5 tại `global.css:136-153`). Quyết định #26.
   - **Thẻ sản phẩm:** ảnh tỷ lệ `1/1` (quyết định #7), `object-fit: cover`, `width="400" height="400" loading="lazy" decoding="async"`. **v1.3:** `ProductCard.astro:13` hiện **không có** `onerror`, nên đây là thêm mới: `onerror="this.onerror=null;this.src='/placeholder-product.svg'"`, để chuyển sang placeholder một lần. Thẻ hiển thị:
     - Badge giảm giá `-XX%` (`--primary` nền, `--on-primary` chữ, 12px).
     - Badge `Hết hàng` khi `effectiveOutOfStock` (nền `rgba(41,40,32,0.88)`, chữ `--on-primary`, 12px).
     - Tên sản phẩm tối đa 2 dòng (14px, weight 600).
     - Giá `Giá từ {displayMinPrice}` (16px, weight 600, `--primary`).
   - **Empty state (`#empty-state`):** hiện khi `filtered.length === 0`. Có nút **"Xóa bộ lọc"** đưa `activeFilter` về `{ mode: 'all' }`, giá về `Tất cả`, sắp xếp về `Mặc định` và xóa ô tìm kiếm. Nhờ `[hidden]` ở đầu CSS, mọi `.product-card` bị ẩn đúng.
   - **Danh mục rỗng (`products: []`, v1.4, #68):** ẩn `.filter-bar` và `#product-grid`, hiện `#empty-state` với thông báo "Chưa có sản phẩm để hiển thị." Không có nút "Xóa bộ lọc" trong trường hợp này.
   - **Lọc chỉ làm ở phía client, không đồng bộ lên URL** (giữ quyết định N6).
   - **Logic lọc là hàm thuần (v1.3, quyết định #41):** toàn bộ logic nằm trong `storefront/src/lib/filter.ts` (mục 6.4), không nằm trong `<script>`. Script trang chỉ đọc DOM, gọi hàm và cập nhật DOM. Hàm chính:

     ```ts
     export interface FilterItem {
       id: string;
       name: string;
       category_id: string | null;
       displayMinPrice: number;
       sort_order: number;
       updated_at: string;
       effectiveOutOfStock?: boolean; // chỉ là dữ liệu cho test N2, không tham gia lọc giá hay chế độ (#79)
     }
     export type PriceBucket = 'all' | 'lt3' | '3to10' | '10to20' | 'gte20';
     export type SortKey = 'default' | 'price_asc' | 'price_desc';
     export interface FilterState {
       query: string;            // chuỗi thô; filterAndSort tự trim và normalizeVi (#62)
       filter: ActiveFilter;
       price: PriceBucket;
       sort: SortKey;
     }
     export function normalizeVi(text: string): string;
     export function priceInBucket(price: number, bucket: PriceBucket): boolean; // [min, max)
     export function filterAndSort<T extends FilterItem>(items: T[], state: FilterState): T[];
     ```

     Quy tắc trong `filterAndSort`:
     - Giá: khi `price !== 'all'` thì giữ item có `priceInBucket(displayMinPrice, price)`. `priceInBucket(_, 'all')` trả `true`.
     - `mode: 'all'`: giữ mọi sản phẩm, kể cả `category_id === null`.
     - `mode: 'category'`: giữ sản phẩm có `category_id === categoryId`. Sản phẩm `null` bị loại.
     - `mode: 'space'`: giữ sản phẩm có `category_id` nằm trong `categoryIds`. Sản phẩm `null` bị loại.
     - Tìm kiếm: `normalizeVi(name).includes(query)`. `query` được `trim()` ở `index.astro:75`, và `filterAndSort` cũng tự `normalizeVi(query.trim())` (idempotent, #62). Query rỗng hoặc chỉ có khoảng trắng: không lọc theo tên.
     - Sắp xếp `price_asc` / `price_desc` theo `displayMinPrice`. Khi bằng giá, hoặc khi `sort === 'default'`, so sánh `sort_order` tăng dần rồi `updated_at` giảm dần (khớp `index.astro:92-93`).
     - Out-of-stock không bị đẩy xuống cuối (N2). `effectiveOutOfStock` không dùng để lọc theo giá hay chế độ; nó chỉ là dữ liệu đầu vào để test N2 (#79).

   - **Catalog lỗi (v1.3, quyết định #48):** nếu `/catalog.json` lỗi khi tải phía client, script ẩn `.filter-bar` và khối Không gian sống (`#khong-gian`). Lưới SSR vẫn giữ nguyên, không bị xóa. Thay vì để chip và select hiện ra nhưng không làm gì, ẩn hẳn chúng. Ghi vào mục 7.
   - **Không có JS (v1.4, #65, thay #49 của v1.3):** script nhỏ `<script is:inline>` trong `<head>` của `BaseLayout` thêm class `js` vào `<html>` (#74). CSS `html:not(.js) .filter-bar { display: none; }` nên khi không có JS, chip và select bị ẩn và không còn điều khiển chết. Lưới SSR đầy đủ vẫn xem được. Chấp nhận, ghi rõ.
6. **Câu chuyện thương hiệu (`#cau-chuyen`) và Cam kết dịch vụ:** render có điều kiện theo mục 5.2. Hiện chưa có nội dung nên ẩn.
7. **Footer:** luôn có tên thương hiệu và copyright. Các dòng sau chỉ hiện khi có cấu hình: hotline (`hotlineDisplay`, liên kết `tel:`), Zalo, địa chỉ, giờ mở cửa. Không để dòng trống. Cỡ chữ 14px, màu `--muted-text`. Hiện tại footer chỉ có copyright (`BaseLayout.astro:76-78`).

### 6.2. Trang chi tiết sản phẩm (`/san-pham/[slug]/`)

- **Body class:** `pageClass="page-product"` (mục 6.0). Header static trên trang này.
- **Breadcrumb:** `Trang chủ / <danh mục, bỏ qua nếu null> / <tên sản phẩm>`. Chữ `--muted-text` (6.03:1 trên `--bg`, đạt), hover `--accent-text`. Không dùng `--muted` cho chữ.
- **Gallery:**
  - Ảnh chính tỷ lệ `1/1`, `object-fit: cover`, `width="840" height="840" fetchpriority="high" decoding="async"` (giữ nguyên như `main`).
  - **Ảnh chính có `onerror` từ markup SSR (v1.3):** `<img ... onerror="this.onerror=null;this.src='/placeholder-product.svg'">`. Hiện `[slug].astro:59-68` không có, nên đây là thêm mới. Cần để lỗi ở lần tải đầu cũng có fallback, không chỉ lỗi sau khi đổi ảnh.
  - Dải thumbnail cuộn ngang (`width="64" height="64" loading="lazy" decoding="async"`). Mỗi thumbnail là `button` có `aria-label` và `aria-pressed`.
  - Chọn biến thể có `image_url` thì đổi ảnh chính và cập nhật thumbnail active. Nếu ảnh biến thể không nằm trong gallery, bỏ highlight thumbnail cũ.
  - **Xử lý lỗi ảnh khi đổi src** (sửa tại `san-pham/[slug].astro:183-187`, quyết định #30): mỗi lần `src` đổi, gắn lại `onerror` để không bị gỡ sau lần lỗi đầu:

    ```js
    function setMainImage(src) {
      if (!mainImg || !src) return;
      mainImg.onerror = () => { mainImg.onerror = null; mainImg.src = '/placeholder-product.svg'; };
      mainImg.src = src;
      thumbBtns.forEach((t) => t.classList.toggle('active', t.dataset.thumbUrl === src));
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
  - **Biến thể hết hàng:** chữ `--muted-text`, viền `--muted`, kèm hậu tố ` (Hết hàng)` (v1.3, quyết định #51: giữ đúng chuỗi hiện có tại `[slug].astro:131`, không đổi thành "· Hết hàng"). Hậu tố nằm trong nhãn nút, cùng cỡ chữ với nút. **Không** dùng `opacity` (`opacity: .55` làm `#333` còn `3.23:1`, không đạt AA). Vẫn bấm được để khách hỏi, quyết định #22.
  - Chọn biến thể cập nhật **đồng thời** `#price-current`, `.cta-price`, badge, ảnh chính, dòng "Đang xem" (`.cta-context`) và nhãn nút Zalo (#77). Hai vị trí giá cùng hiện dưới 768px, nên JS phải ghi cả hai; nếu không sẽ lệch giá.
    - Nút Zalo mang `data-cta-zalo`, `data-label-default="Nhắn Zalo"` và `data-label-oos="Hỏi khi có hàng"`. Khi `isOos`, JS đổi nhãn sang `data-label-oos`; khi không, trả về `data-label-default`. `href` không đổi (`zaloUrl`).
    - Tên biến thể đọc từ `data-variant-name` (thuộc tính mới, gắn trên nút `.variant-btn`). Hiện nút chỉ có `data-variant-id`, `data-price`, `data-original-price`, `data-status`, `data-image-url`.
  - Biến thể mặc định là biến thể đầu tiên `active` (`initialVariant`, như `san-pham/[slug].astro:22`), nếu không có thì biến thể đầu tiên.
- **Định nghĩa `isOos`** (khớp logic `initialOutOfStock` hiện tại, `san-pham/[slug].astro:26-27`):
  `isOos = product.status === 'out_of_stock' || selectedVariant?.status === 'out_of_stock'`.
  - Trường hợp sản phẩm không có biến thể: `isOos = product.status === 'out_of_stock'`. Không render Variant Selector.
  - Khi `isOos`: badge `Hết hàng` hiện, và nút Zalo đổi nhãn thành **"Hỏi khi có hàng"**. Nút Gọi điện giữ nhãn "Gọi điện". Hành vi (liên kết tel/Zalo) không đổi, quyết định #10.
- **Thanh CTA (một component duy nhất):**
  - Chỉ render khi có ít nhất một trong hai nút (`hotlineTel` hoặc `zaloUrl` không rỗng).
  - Cấu trúc: `<nav class="cta-bar" aria-label="Liên hệ nhanh">` gồm hai hàng. **Hàng 1:** `.cta-price` (giá hiện tại) và `.cta-context` (dòng "Đang xem: {tên biến thể} · {giá}", ẩn khi sản phẩm không có biến thể). Cả hai đặt `white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0` (#76). Ellipsis chỉ hiện trên một dòng khi có `nowrap` và `overflow: hidden`; `min-width: 0` cho phép phần tử co lại trong flex. Nhờ vậy hàng 1 luôn một dòng và ngưỡng 120px ở #59 có nghĩa. **Hàng 2:** hai nút chia đều `flex: 1 1 0`: **Gọi điện** (`tel:`) dùng `.btn-primary`; **Nhắn Zalo** (`zaloUrl`, hoặc "Hỏi khi có hàng" khi `isOos`) dùng `.btn-outline` (mục 6.3, #58).
  - **Dòng "Đang xem" (v1.3):** ẩn hoàn toàn khi sản phẩm không có biến thể (`product.variants.length === 0`, `[slug].astro:114` là điều kiện render Variant Selector). Khi đó thanh CTA chỉ còn giá và hai nút.
  - **Dưới 768px:** `position: fixed; bottom: 0; left: 0; right: 0;` nền `--surface`, viền trên `--border`, `padding: 8px max(16px, env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left))` (thứ tự CSS: trên, phải, dưới, trái; #70), `gap: 8px` giữa các hàng và nút, nút `min-height: 44px`.
  - **Từ 768px:** `position: static`, nằm trong cột thông tin sản phẩm ngay dưới chọn biến thể. Không fixed, không padding đáy. Ẩn hàng 1 (giá và "Đang xem") vì giá đã có trong `.price-box` và Variant Selector nằm ngay phía trên. Chỉ giữ hàng 2 (hai nút) (#59).
  - Chỉ có **một** bộ nút trong DOM. Không dùng hai bộ nút ẩn bằng CSS. Quyết định #23.
  - **Chiều cao không cố định:** JS đo `offsetHeight` của `.cta-bar` bằng `ResizeObserver` và ghi vào `--cta-h` trên `document.documentElement`. Dưới 768px, `body.page-product { padding-bottom: var(--cta-h); }` và toast dùng `bottom: calc(var(--cta-h) + 16px)`. Không dùng con số 84px cố định. Ngưỡng kiểm ở 375px: `.cta-bar` ≤ 120px (#59).
  - **Kiểm tra bắt buộc ở 375px:** giá, dòng "Đang xem" và hai nút 44px phải nằm gọn, chiều cao thanh CTA đo được và ghi vào báo cáo (checklist mục 9).
- **Chia sẻ:** nút `ShareButton` nằm **inline** dưới khối thông tin, không nằm trong thanh CTA (để thanh CTA chỉ có giá, "Đang xem" và hai nút chính).
  - Luồng code hiện có (`ShareButton.astro:50-66`) được giữ: `navigator.share` nếu có, rồi `navigator.clipboard`, rồi `execCommand('copy')`.
  - **Toast (v1.4, quyết định #45, #57):** `<div class="toast" role="status" aria-live="polite">` luôn có trong DOM (không dùng `hidden`, vì `ShareButton.astro:13` đang dùng `hidden` và làm mất vùng live region). Hiển thị bằng class: JS thêm `.toast--visible` (đặt `opacity: 1; pointer-events: auto`), 2,5 giây thì bỏ. Mặc định `.toast { opacity: 0; pointer-events: none; }`. Không dùng `visibility: hidden` (v1.4, #57): nó cũng gỡ vùng khỏi cây trợ năng, giống `hidden`. Nội dung đổi bằng `textContent`: "Đã sao chép liên kết" khi thành công, "Không thể sao chép liên kết" khi lỗi. Dưới 768px: `bottom: calc(var(--cta-h) + 16px)` trong `@media (max-width: 767px)`, để không đè thanh CTA. Từ 768px: `bottom: 20px`. Quyết định #16.
  - Trình duyệt trong Zalo in-app thường không có `navigator.share`, nên Chia sẻ rơi về clipboard (A7).
- **Thông số kỹ thuật (`specs`):** bảng render theo `sort_order` khi `specs.length > 0`. Nhãn `th` dùng `--muted-text`, nền `--bg`.
- **Mô tả sản phẩm:** plain text (`white-space: pre-line`, 16px, line-height 1.65).
- **Meta:** `og:image` theo mục 5.4. Khi sản phẩm chưa có ảnh, rơi về `siteConfig.defaultOgImage`.

### 6.3. Trang 404 và nút chính (`404.astro`, `.btn-primary`)

- **Định nghĩa nút (v1.3, quyết định #46):**
  - `.btn-primary`: `display: inline-flex; align-items: center; min-height: 44px; padding: 10px 16px; background: var(--primary); color: var(--on-primary); border: 1px solid var(--primary); border-radius: var(--radius); font-weight: 600; text-decoration: none;`.
  - `.btn-primary--inverse`: modifier cho nút đặt trên ảnh tối (hero). `background: var(--surface); color: var(--primary); border-color: var(--surface);`.
  - `.btn-outline` (v1.4, #58): nút phụ cho Zalo, trên nền sáng. `display: inline-flex; align-items: center; min-height: 44px; padding: 10px 16px; background: var(--surface); color: var(--primary); border: 1px solid var(--primary); border-radius: var(--radius); font-weight: 600; text-decoration: none;`. Tương phản: `--primary` trên `--surface` 14,8:1 (chữ và viền).
  - Focus trên hero (v1.4, #60): `.hero :focus-visible { outline-color: var(--on-primary); }`. Viền `--primary` chỉ đạt khoảng 2,7:1 trên lớp phủ 0,70, dưới 3:1 của WCAG 1.4.11.
- Nút "Quay về trang chủ" (`404.astro:9`) đổi từ `class="share-btn"` sang `class="btn-primary"`. Quyết định #36.
- Tiêu đề và nội dung dùng `--text` và `--muted-text`. Không có `.btn-primary` trong code hiện tại (xem mục 2, dòng 25).

### 6.4. Sơ đồ file cần thay đổi trong `storefront/`

| File | Thay đổi |
|---|---|
| `storefront/src/site.config.ts` | Bỏ `as const`, thêm `interface SiteConfig` (5.1). Điền thông tin Xưởng Gỗ Sơn Hải. Các trường marketing để trống (Q1). `defaultOgImage` giữ SVG ở P0 |
| `storefront/src/styles/global.css` | `[hidden]` đầu file, token mới (4.1, 4.3), thang cỡ chữ và khoảng cách (4.4), `--header-h` và `scroll-margin-top`, `prefers-reduced-motion`, `:focus-visible`, `.chips` một hàng cuộn có `padding: 4px`, `.chip { flex: 0 0 auto; white-space: nowrap; }`, lưới 2 → 3 → 4, `.filter-details` (`display: contents` từ 768px), `.cta-bar` (hai hàng), `.btn-primary`, `.btn-primary--inverse`, `.btn-outline`, `.hero` (16:9, 4:3 dưới 768px), `html:not(.js) .filter-bar`, `body.page-product { --header-h: 0px; }`, `.page-wrap` safe-area, footer, toast (`.toast--visible`, `bottom` theo `--cta-h`) |
| `storefront/src/layouts/BaseLayout.astro` | `viewport-fit=cover`, prop `pageClass` (6.0), Announcement Bar có điều kiện, footer có nội dung (6.1 mục 7), tagline và mô tả có điều kiện (5.2), script `js` `<script is:inline>` trong `<head>` (6.1 mục 5, #65, #74) |
| `storefront/src/components/ProductCard.astro` | Tỷ lệ `1/1`, badge và giá theo bảng màu mới, **thêm** `onerror` một lần (v1.3), giữ `width`/`height`/`loading`/`decoding` |
| `storefront/src/components/ShareButton.astro` | Giữ luồng `navigator.share` → clipboard → `execCommand`. Toast: `role="status"` luôn có trong DOM, bật bằng `.toast--visible`, bỏ `hidden` (6.2). Đổi màu |
| `storefront/src/pages/index.astro` | Hero (`<img>` tuyệt đối, có điều kiện), `<section id="san-pham">`, chip theo `ActiveFilter`, nhãn "Đang lọc", `<details class="filter-details">` với `#price-select` và `#sort-select`, `summary` có đếm, empty state có "Xóa bộ lọc", map `categorySlugs` lúc build và `data-category-ids`, ẩn chip rỗng, ẩn `.filter-bar` và khối Không gian sống khi catalog lỗi. Logic thuần chuyển sang `lib/filter.ts` |
| `storefront/src/lib/filter.ts` | **Mới, bắt buộc (v1.3):** `normalizeVi`, `priceInBucket`, `filterAndSort`, các kiểu `ActiveFilter`, `FilterState`, `FilterItem` (6.1 mục 5) |
| `storefront/src/lib/filter.test.ts` | **Mới, bắt buộc (v1.3):** Vitest, bộ test tối thiểu ở mục 9 |
| `storefront/src/pages/san-pham/[slug].astro` | Gallery `1/1` giữ thuộc tính, `onerror` trên ảnh chính (SSR), `setMainImage` gắn lại `onerror`, `isOos`, một `.cta-bar`, dòng "Đang xem" ẩn khi không có biến thể, `ShareButton` inline, `ogImage` có điều kiện placeholder (`[slug].astro:41`) |
| `storefront/src/pages/404.astro` | Nút `.btn-primary` (6.3) |
| `storefront/public/placeholder-product.svg` | Đổi sang bảng gỗ (4.5) |
| `storefront/public/favicon.svg` | Nền `--primary` (quyết định #14) |
| `storefront/public/hero-living-room.png` | **Chỉ thêm khi Q2 được duyệt.** Tạo từ file nguồn khi triển khai (A6). Không tạo ảnh mới. Không thêm vào P0 nếu Q2 chưa trả lời (#47) |

**Không thay đổi:** `worker/**`, `storefront/src/lib/env.ts`, `storefront/src/lib/catalog.ts` (không đổi schema và không đổi logic tính giá), `storefront/astro.config.mjs`, `storefront/package.json`, `package.json`. Không thêm dependency.

---

## 7. Xử lý trường hợp biên & lỗi

| Tình huống | Cách xử lý |
|---|---|
| `category.slug` trong `livingSpaces` không có trong API | `console.warn` lúc build, bỏ slug đó, ẩn thẻ nếu không còn sản phẩm |
| `livingSpaces` rỗng (P0) | Ẩn section và link nav `#khong-gian`. Đường `mode: 'space'` vẫn được test qua `filter.test.ts` (5.3) |
| Sản phẩm có `category_id === null` | Chỉ hiện ở `mode: 'all'`. Không hiện ở `mode: 'category'` hay `mode: 'space'`. Breadcrumb bỏ qua phần danh mục |
| Danh mục không có sản phẩm nào | Ẩn chip (v1.3, quyết định #49) |
| Sản phẩm không có ảnh | `coverUrl` là `PLACEHOLDER_IMAGE` (`catalog.ts:94`). og:image rơi về `siteConfig.defaultOgImage` (5.4) |
| Sản phẩm không có biến thể | Dùng `base_price` và `original_price`. Không render Variant Selector, ẩn dòng "Đang xem". `isOos = product.status === 'out_of_stock'` |
| Tất cả biến thể `out_of_stock` | `effectiveOutOfStock = true`, `displayMinPrice = min(variants.price)` (khớp `catalog.ts:105-106`), badge `Hết hàng`, nút Zalo "Hỏi khi có hàng" |
| Product `status = 'out_of_stock'` nhưng có biến thể `active` | Product thắng: `isOos = true` (khớp `catalog.ts`) |
| Biến thể đang chọn hết hàng | Badge `Hết hàng` trên khối giá, nút Zalo "Hỏi khi có hàng", biến thể vẫn bấm được (#22) |
| Ảnh R2 lỗi hoặc 404 ở lưới | `onerror` trên `ProductCard` đặt `this.onerror=null` rồi đổi `src` sang placeholder (v1.3: thêm mới, xem 6.1) |
| Ảnh R2 lỗi hoặc 404 ở trang chi tiết, lần tải đầu | `onerror` trong markup SSR của ảnh chính (v1.3: thêm mới, xem 6.2) |
| Ảnh R2 lỗi khi đổi biến thể hoặc thumbnail | `setMainImage` gắn lại `onerror` mỗi lần đổi `src` (#30) |
| `filtered.length === 0` | Nhờ `[hidden]`, mọi `.product-card` ẩn. `#empty-state` hiện, có nút "Xóa bộ lọc" |
| `products: []` (danh mục trống, v1.4) | Ẩn `.filter-bar` và `#product-grid`, hiện `#empty-state` không có nút "Xóa bộ lọc" (#68) |
| Chưa có hotline hoặc Zalo | Ẩn đúng nút đó. Nếu cả hai trống thì ẩn luôn `.cta-bar`, không hiển thị số hay link giả |
| Chưa có địa chỉ, giờ, câu chuyện, cam kết, tagline, mô tả | Ẩn section hoặc dòng đó (5.2). `description` meta vẫn phải có giá trị (xem 5.1) |
| Mô tả sản phẩm rỗng | Ẩn section "Mô tả sản phẩm" |
| Tên hoặc giá dài ở 375px | Giá và dòng "Đang xem" cắt bằng ellipsis (#58). `.cta-bar` đo chiều cao bằng `ResizeObserver` (#23), ngưỡng 120px (#59) |
| Mở bằng Zalo in-app trên iOS hoặc Android | `viewport-fit=cover`, `env(safe-area-inset-bottom)`, body có padding đáy theo `--cta-h`. Thanh CTA không che footer |
| Trình duyệt không có `navigator.share` | Rơi về clipboard, toast (6.2) |
| Link sản phẩm `hidden` | Không có trang tĩnh, rơi vào `/404`. Hành vi SSG đã có, không đổi |
| `catalog.json` lỗi khi tải phía client (v1.3) | Ẩn `.filter-bar` và khối Không gian sống. Giữ lưới SSR, không xóa (quyết định #48). Trước v1.3, chip và select vẫn hiện nhưng không làm gì (`index.astro:74`) |
| Không có JS (v1.4) | Lưới SSR và mọi trang đều dùng được. `html:not(.js) .filter-bar` ẩn chip và select, nên không có điều khiển chết (#65) |
| Dữ liệu CMS đã đổi nhưng chưa publish | Storefront vẫn hiện dữ liệu cũ đến khi chủ shop bấm Xuất bản (A5) |
| `hero.title` và `hero.image` đều rỗng (P0 mặc định) | Không render hero. H1 trang chủ là `siteConfig.name` (#56). Nếu có title nhưng thiếu ảnh: nền `--secondary`, không vỡ layout (5.2) |
| Ảnh `coverUrl` không phải JPG/PNG | Spec không kiểm định định dạng (A10). Ghi nhận là rủi ro với og:image |
| Header dài hơn dự kiến ở 375px | Chiều cao đo bằng `ResizeObserver` vào `--header-h`, `scroll-margin-top` tự theo (4.2, #40) |

---

## 8. Nhật ký quyết định & kết quả review

### 8.1. Quyết định đã khóa

Quyết định #1–#4 giữ từ bản nháp. Quyết định #5 trở đi được thêm khi xử lý vòng review. Mục **(v1.2)** đánh dấu quyết định mới hoặc đổi trong vòng 2. Mục **(v1.3)** đánh dấu quyết định mới hoặc sửa trong vòng 3. Mục **(v1.4)** đánh dấu quyết định mới hoặc sửa trong vòng 4 (#56 trở đi). Mục **(v1.5)** đánh dấu quyết định mới hoặc sửa trong vòng 5 (#73 trở đi). Quyết định #17 của v1.1 đã bị bỏ (xem bên dưới).

| # | Quyết định | Phương án khác đã cân nhắc | Lý do chọn |
|---|---|---|---|
| #1 | Giữ Astro SSG tĩnh, không giỏ hàng, thanh toán, hay API mới | Giỏ hàng `localStorage`, backend e-commerce đầy đủ | YAGNI, tận dụng hạ tầng Cloudflare hiện có |
| #2 | API `/api/build/catalog` là nguồn dữ liệu chính, `site.config.ts` là lớp biên tập | Tự động 100% từ API | Trình bày thương hiệu gỗ mà không sửa DB hay Admin |
| #3 | CTA tối giản: Gọi điện, Zalo, Chia sẻ | Nút copy biến thể, danh sách quan tâm `localStorage` | Giữ tinh thần tối giản đã chốt |
| #4 | Phương án A: Pure YAGNI (vanilla CSS, không route `/danh-muc/[slug]/`, không tự lọc `specs`) | Phương án B, C (Tailwind, refactor lớn) | Không thêm dependency, ít bảo trì |
| #5 | Tách hai vai trò xám: `--muted` chỉ cho viền control, `--muted-text` cho chữ | Một token xám cho cả hai | `#858178` không đạt chữ (3.69:1) |
| #6 | Nhãn sắp xếp "Mới nhất" đổi thành "Mặc định" | Thêm sort theo `updated_at` | Thứ tự thực tế là `sort_order` rồi `updated_at` (`index.astro:92-93`) |
| #7 | Thẻ sản phẩm và gallery đều `1/1` | `4/3` cho thẻ | Đồng nhất với gallery |
| #8 | Trang chi tiết: header không sticky, không có ô tìm kiếm | Giữ sticky | Giữ không gian đọc trên màn hình nhỏ |
| #9 | (v1.2) Mobile: lọc giá và sắp xếp gom vào `<details>`. **Một DOM duy nhất**. Một dòng JS đặt `open` theo `matchMedia('(min-width:768px)')` và cập nhật khi đổi kích thước | Hai bộ select ẩn/hiện bằng CSS (`#sort-select` lặp). Gộp thành một select | Tránh trùng ID. Trạng thái mở do JS đồng bộ theo màn hình (xem #42) |
| #10 | (v1.2) Biến thể hết hàng: chỉ nút Zalo đổi nhãn thành "Hỏi khi có hàng". Nút Gọi giữ nguyên. Hành vi không đổi | Ẩn CTA hoặc vô hiệu hóa | Khách vẫn hỏi được. Không đổi hành vi |
| #11 | (v1.2) Dòng "Đang xem: {biến thể} · {giá}" trong thanh CTA, ẩn khi không có biến thể (v1.3) | Nút copy thông tin biến thể (bị loại theo #3) | Gọi và Zalo không mang ngữ cảnh biến thể |
| #11b | `history.replaceState` với `#variant-id` không làm trong P0 | Làm ngay | YAGNI. Ghi nhận cho P1, không hỏi chủ shop |
| #12 | N6 giữ nguyên: lọc và tìm kiếm không đồng bộ lên URL | Đồng bộ query string | Giữ N6 |
| #13 | (v1.2, **sửa bởi #47 ở v1.3**) `defaultOgImage` và fallback hero dùng ảnh raster, không SVG | Giữ SVG | Ghi chú: v1.3 giữ SVG ở P0 đến khi Q2 duyệt ảnh. Fallback hero là nền `--secondary`, không phải ảnh |
| #14 | Favicon đổi nền sang `--primary` | Giữ `#ee4d2d` | Bỏ hoàn toàn tông cam. Thay đổi tự thêm, ghi là quyết định của spec (Q5) |
| #15 | Badge giảm giá: nền `--primary`, chữ `--on-primary` | Nền `#ffe97a`, chữ `--accent-text` | 14.80:1 |
| #16 | Toast chia sẻ đặt phía trên thanh CTA đáy trên mobile (`bottom: calc(var(--cta-h) + 16px)`) | Giữ `bottom: 20px` | Toast bị thanh CTA đè |
| #17 | (v1.2) **Đã bỏ** cảnh báo `[` trong tên (v1.1 §5.3). Không còn `console.warn` cho placeholder | Giữ cảnh báo | Tên đã điền thật, YAGNI |
| #18 | (v1.2, **bị thay bởi #66 ở v1.4**) Ảnh hero chuyển PNG sang JPEG (chất lượng ~82, progressive), không resize, không upscale | Giữ PNG | Đã bỏ bước nén JPEG ở v1.4: không có công cụ được chỉ định và không thêm dependency. PNG 1,4 MB là rủi ro hiệu năng đã ghi nhận |
| #19 | (v1.2) Bỏ `as const` trong `site.config.ts`, khai báo `interface SiteConfig` với kiểu `string` | Giữ `as const` | Với `as const`, so sánh `!== ''` gây TS2367 và `npm run check` fail |
| #20 | (v1.2) Lớp phủ hero `rgba(41,40,32,0.70)`, chữ `--on-primary` | `0.65` | Tính trên nền trắng đã composite (trường hợp xấu nhất): 0.70 cho khoảng `5,5:1`, 0.65 cho khoảng `4,7:1`. Cả hai đều đạt AA 4,5:1. Chọn 0.70 làm biên an toàn (v1.4 sửa: v1.3 ghi 0.65 không đạt AA, sai) |
| #21 | (v1.2) Hero là `<img>` tuyệt đối, `fetchpriority="high"`, không lazy, `alt` có nghĩa | CSS `background-image` | Hero là phần tử LCP, cần tải sớm và có `alt` |
| #22 | (v1.2) Biến thể hết hàng không dùng `opacity`. Chữ `--muted-text`, viền `--muted`, vẫn bấm được | `opacity: .55` | `opacity .55` làm `#333` còn `3.23:1`, không đạt AA |
| #23 | (v1.2) **Một** component `<nav class="cta-bar">`: `position: fixed` dưới 768px, `static` từ 768px. Chiều cao đo bằng `ResizeObserver`, ghi vào `--cta-h`. Chia sẻ đặt inline ngoài thanh CTA | Hai bộ nút ẩn bằng CSS, con số 84px cố định | Một DOM, không trùng ID, không lệch khi đổi cỡ chữ |
| #24 | (v1.2) Thêm prop `pageClass` vào `BaseLayout.astro`. Trang chi tiết dùng `page-product` để header static | Logic riêng trong từng trang | Một nơi quản lý bố cục chung |
| #25 | (v1.2, **sửa v1.3**) Chips là single-select theo `ActiveFilter` (mục 6.1 mục 5): `mode: 'all'` hoặc `mode: 'category'` làm chip sáng; `mode: 'space'` (từ Không gian sống) không làm chip nào sáng, có nhãn "Đang lọc: {tên}" kèm nút xóa. Một hàng cuộn ngang, nằm ngoài `<details>` | Chips nhiều chọn, chips wrap | v1.2 viết "khớp với Không gian sống" là sai: Không gian sống đặt một TẬP danh mục, còn chip chỉ là một danh mục hoặc Tất cả. Sửa `flex-wrap` tại `global.css:104-108` |
| #26 | (v1.2) Lưới 2 cột dưới 768px, **3 cột** từ 768px, **4 cột** từ 1024px | 2 → 4 → 5 (hiện tại, `global.css:136-153`) | Thẻ rộng hơn, tên 2 dòng dễ đọc trên tablet |
| #27 | (v1.2) `<details>` đồng bộ `open` bằng `matchMedia`, không tạo DOM thứ hai. Script có `if (!filterDetails) return;` (v1.3) | CSS-only | Trạng thái mở phải đổi theo màn hình. Trình duyệt rất cũ ngoài phạm vi P0 |
| #28 | (v1.2) `[id] { scroll-margin-top: var(--header-h) }`. `scroll-behavior: smooth` chỉ trong `@media (prefers-reduced-motion: no-preference)` | Không xử lý | Tiêu đề neo không bị header che. Tôn trọng cài đặt giảm chuyển động |
| #29 | (v1.2) og:image của sản phẩm: nếu `coverUrl === PLACEHOLDER_IMAGE` thì dùng `siteConfig.defaultOgImage` | Giữ `product.coverUrl` | Trả lời Q6 của v1.1. Mặc định là SVG ở P0 (#47) |
| #30 | (v1.2) `setMainImage(src)` gắn lại `onerror` mỗi lần đổi `src`. v1.3 thêm `onerror` trong markup SSR của ảnh chính | Gắn một lần | Biến thể đổi ảnh vẫn có fallback, và lần tải đầu cũng có |
| #31 | (v1.2) `aria-pressed` cho chip, nút biến thể, thumbnail. `role="status"` cho toast (luôn có trong DOM, xem #45). `:focus-visible` rõ cho chip, nút, CTA, select | Không xử lý | WCAG và dùng bàn phím |
| #32 | (v1.2) Footer: tên, copyright, và hotline/Zalo/địa chỉ/giờ khi có cấu hình. Cỡ chữ 14px | Chỉ copyright (hiện tại) | Khách tìm số điện thoại ở cuối trang |
| #33 | (v1.2) Khoảng giá nửa mở `[min, max)`, lọc theo `displayMinPrice`. Map `categorySlugs` → `category_id` lúc build, đặt `data-category-ids` | Map ở client | Không đổi API, không đổi schema |
| #34 | (v1.2) Không dùng. Nhãn sắp xếp là #6 | — | — |
| #35 | (v1.2, **nâng thành bắt buộc ở #41**) Tách `filterAndSort` thành hàm thuần trong `lib/filter.ts`, test bằng Vitest | Logic trong `<script>` như hiện tại | Test được logic lọc. Dự án đã có test cho `catalog.ts` |
| #36 | (v1.2) `404.astro` dùng `.btn-primary` định nghĩa mới, thay `.share-btn` (định nghĩa ở #46) | Giữ `.share-btn` | Nút quay về là hành động chính của trang |
| #37 | (v1.2, **sửa bởi #43**) Thang khoảng cách 4/8/12/16/24/32, một radius `8px` cho mọi control và thẻ. Thang cỡ chữ: xem #43 | Pill radius, nhiều cỡ chữ hơn | Bớt biến thể, dễ bảo trì |
| #38 | (v1.2) Thang và token lấy từ spec này. Không tạo token ngoài bảng 4.1 | Hex lẻ | Mục 4.3 không còn hex lẻ ngoài `:root` (trừ file SVG) |
| #39 | (v1.3) `ActiveFilter` là một union `all \| category \| space` (mục 6.1). Chip chỉ sáng khi `mode` là `all` (chip Tất cả) hoặc `category` (chip khớp). Thẻ Không gian sống đặt `mode: 'space'`, không chip nào sáng. Thẻ có `data-category-ids` | Bộ chọn chip đa năng; hai biến riêng (`selectedCategory`, `spaceCategories`) | Một state, không mâu thuẫn. Khớp đặc tả v1.2 đã sửa ở #25 |
| #40 | (v1.3) `--header-h` đo bằng `ResizeObserver` trên `.site-header` (cùng cơ chế `--cta-h`). Bố cục 375px: hàng logo, hàng ô tìm kiếm full-width | Header không sticky dưới 768px | Khách mobile cần tìm kiếm luôn sẵn. Header đổi chiều cao theo breakpoint 540px, nên cần đo |
| #41 | (v1.3, nâng từ #35) Logic lọc là hàm thuần trong `lib/filter.ts`, test Vitest **bắt buộc** (bộ test ở mục 9) | Chỉ kiểm tay | Lỗi lọc ảnh hưởng trực tiếp đến khả năng tìm sản phẩm. Chạy được trên CI (`npm test`) |
| #42 | (v1.3) `<details>` giữ `open` trong HTML để không có JS vẫn thấy bộ lọc. JS đồng bộ `open` theo màn hình. Chấp nhận nháy layout trên mobile trước khi JS chạy. Summary hiện số bộ lọc đang bật: "Lọc và sắp xếp (N)". Desktop: `display: contents` | Bỏ `open` (mobile không có JS sẽ mất bộ lọc) | Đánh đổi có chủ đích. Nháy là ngắn và có thể chấp nhận. Mất bộ lọc thì tệ hơn |
| #43 | (v1.3) Thang cỡ chữ thành **8 cỡ**: 12, 14, 16, 18, 22, 24, 28, 40. Thêm 18px cho tên thương hiệu (`.brand-link`). H2 section đổi từ 16px sang **22px** (đã có trong thang v1.2) | 7 cỡ, bỏ 18px và để tên thương hiệu 16px; H2 giữ 16px | Tên thương hiệu cần nổi hơn 16px trên header. H2 22px khớp thang đã định. Đây là thay đổi thị giác, ghi nhận rõ |
| #44 | (v1.4) Bỏ, số giữ nguyên để không đánh số lại | — | — |
| #45 | (v1.3) Toast chia sẻ: `role="status"` luôn có trong DOM. Hiển thị bằng class `.toast--visible`, không dùng `hidden`. (v1.4, #57: ẩn bằng `opacity` và `pointer-events`, không dùng `visibility: hidden`.) Dưới 768px `bottom: calc(var(--cta-h) + 16px)` trong media query | Giữ `hidden` (`ShareButton.astro:13`) | `hidden` gỡ vùng live region khỏi accessibility tree nên thông báo có thể không được đọc. Đổi class giữ được vùng đó (cần kiểm bằng thiết bị thật, A11) |
| #46 | (v1.3) `.btn-primary` (nền `--primary`, chữ `--on-primary`, `min-height: 44px`) và modifier `.btn-primary--inverse` (nền `--surface`, chữ `--primary`) cho hero. Định nghĩa tại mục 6.3 | Một nút đảo màu theo ngữ cảnh | Hai nền khác nhau cần hai biến thể rõ ràng. Tránh xung đột giữa 6.1 và 6.3 |
| #47 | (v1.3, **sửa #13 và #22 ở v1.2**) P0 ship với `defaultOgImage = '/placeholder-product.svg'` và `hero.image = ''`, `hero.title = ''` (hero không render, #56). Ảnh mood chỉ đưa vào khi Q2 được duyệt, khi đó mới đổi `defaultOgImage` sang `hero-living-room.png` | Giữ ảnh mood làm og và hero ngay | Ảnh mood chưa được chủ shop duyệt (A3). Không dùng ảnh chưa duyệt làm nhận diện công khai khi chia sẻ. Đánh đổi: og:image trang chủ kém hơn trong P0 (A12) |
| #48 | (v1.3) Khi `catalog.json` lỗi phía client: ẩn `.filter-bar` và khối Không gian sống. Giữ lưới SSR | Chỉ giữ lưới, để chip và select hiện nhưng không làm gì | Không có điều khiển chết. Người dùng không tưởng lọc đang hoạt động |
| #49 | (v1.3, **cập nhật ở v1.4 theo #65**) Ẩn chip danh mục không có sản phẩm. Không có JS: ẩn `.filter-bar`, không còn chip vô hiệu | Hiện chip rỗng; thêm `<noscript>`; chip hiện nhưng vô hiệu (v1.3) | Chip rỗng dẫn đến trang trống. Không có điều khiển chết. Lưới SSR vẫn xem được |
| #50 | (v1.3) Safe-area ngang: `.page-wrap` dùng `max(16px, env(safe-area-inset-left/right))` | Không xử lý (chấp nhận) | Landscape trên iPhone có tai thỏ cần đệm ngang. Chi phí thấp |
| #51 | (v1.3) Hậu tố biến thể hết hàng là ` (Hết hàng)` (khớp `[slug].astro:131`). Không đổi code | ` · Hết hàng` (v1.2) | Chọn chuỗi đang có trong code, không sửa code chỉ để khớp văn bản spec |
| #52 | (v1.3) Bỏ `--accent-text-alt` và `--muted-text-alt` (không dùng, YAGNI) | Giữ để dùng sau | Không có chỗ nào trong spec dùng. Thêm lại khi cần |
| #53 | (v1.3) Các trường marketing (tagline, mô tả, eyebrow, tiêu đề, phụ đề, nhãn CTA hero) để trống. Không tự viết slogan | Giữ placeholder do spec viết (v1.2) | Nội dung quảng bá do chủ shop quyết định (Q1). Không bịa câu chữ thương hiệu |
| #54 | (v1.3) Kiểm tương phản: script inline (không lưu vào repo) tính các cặp ở mục 4.1 và lớp phủ hero, ghi kết quả vào báo cáo | Test Vitest đọc token | Không thêm file test ngoài phạm vi. Các token này ít thay đổi |
| #55 | (v1.3, **sửa ở v1.4 bởi #64**) Lớp phủ hero đo lại bằng script: khoảng `5,5:1` với 0.70. Bản v1.3 ghi `5.58:1` và cho 0.65 là không đạt, cả hai đều sai | Giữ `5.58:1` | Làm tròn 8-bit cho 5,52 và không làm tròn cho 5,55. Kết luận đúng: cả 0.70 và 0.65 đạt AA |
| #56 | (v1.4, điểm 1) Hero P0 không render khi `hero.title` và `hero.image` đều rỗng. Khi render: khung `.hero` cố định 16:9 (4:3 dưới 768px). H1 trang chủ là `hero.title`, nếu rỗng thì `siteConfig.name` | Hero luôn có nền `--secondary` (v1.3) | Không dựng khối rỗng khi không có nội dung (YAGNI). Trang vẫn có đúng một H1 mà không bịa nội dung. Chiều cao cố định tránh CLS khi ảnh tải |
| #57 | (v1.4, điểm 2) Toast: `role="status"` luôn trong cây trợ năng. Ẩn bằng `opacity: 0; pointer-events: none`, hiện bằng `.toast--visible`. JS chỉ đổi `textContent` và class | `visibility: hidden` (v1.3) | `visibility: hidden` và `hidden` đều gỡ vùng khỏi cây trợ năng. Kiểm bằng trình đọc màn hình (mục 9) |
| #58 | (v1.4, điểm 3) Thanh CTA gồm hai hàng. Hàng 1: giá và "Đang xem", cắt ellipsis. Hàng 2: hai nút chia đều. Gọi dùng `.btn-primary`, Zalo dùng `.btn-outline` (viền và chữ `--primary` trên `--surface`) | Zalo dùng `.btn-primary--inverse` | `.btn-primary--inverse` chỉ dành cho nền tối (hero). Hai nút cùng cỡ, cùng độ nổi bật trên nền sáng |
| #59 | (v1.4, điểm 3, 9) Ngưỡng 375px: `.cta-bar` ≤ 120px, đo bằng `ResizeObserver`. Từ 768px ẩn hàng 1 (giá và "Đang xem", dùng class `.cta-price` và `.cta-context`), chỉ giữ hai nút | Giữ giá ở ≥768px | Giá đã có trong `.price-box` ngay phía trên. Tránh trùng thông tin và trùng `#price-current` |
| #60 | (v1.4, điểm 8) Focus trên hero: `.hero :focus-visible { outline-color: var(--on-primary); }` | Viền `--primary` | `--primary` trên lớp phủ 0,70 chỉ đạt khoảng 2,7:1, dưới 3:1 (WCAG 1.4.11). `--on-primary` đạt khoảng 5,5:1 |
| #61 | (v1.4, điểm 4) Thứ tự triển khai theo pha có cổng kiểm (mục 8.5) | Một bước lớn | Dễ khoanh vùng lỗi, phù hợp TDD cho logic lọc |
| #62 | (v1.4, điểm 5, 6) `filterAndSort` tự `trim()` và `normalizeVi` query (idempotent). `FilterState.query` là chuỗi thô | Query đã normalize trước khi vào hàm | Hàm thuần đúng khi gọi từ nơi khác. `normalizeVi` idempotent nên trim và normalize hai lần không đổi kết quả |
| #63 | (v1.4, điểm 5) Bổ sung ca kiểm thử AND, out-of-stock, biên giá `[min, max)` tại 3 và 20 triệu, `normalizeVi` với `Đ` hoa, query rỗng hoặc khoảng trắng (mục 9) | Chỉ các ca cũ | Đây là các nhánh dễ sai khi chuyển logic từ `<script>` sang hàm thuần |
| #64 | (v1.4, điểm 7) Số tương phản hero ghi là khoảng 5,5:1 (đạt ngưỡng 4,5:1), không ghi một số thập phân cụ thể. Mục 4.1 và 6.1 mục 3 ghi lại | Giữ 5,58:1 | Làm tròn từng kênh 8-bit cho 5,52 và không làm tròn cho 5,55. Ngưỡng AA mới là điều quyết định |
| #65 | (v1.4, điểm 10, thay #49) Cờ `js`: script nhỏ trong `<head>` thêm class `js` vào `<html>`. CSS `html:not(.js) .filter-bar { display: none; }`. Áp dụng cho cả #48 và #49 | Ẩn chip và select bằng JS. `<noscript>` | Một nguyên tắc: không bao giờ có điều khiển chết. Script đặt trong `<head>` nên class có trước khi render |
| #66 | (v1.4, điểm 12, thay #18) Ảnh hero giữ PNG gốc 1280×720, tên file `hero-living-room.png`. Bỏ bước nén JPEG. Trước khi duyệt, lưu bản gốc vào `docs/assets-src/` (không nằm trong `public/`) hoặc nhận lại từ chủ shop; không dùng thư mục Temp | Chuyển JPEG (v1.2) | Không có công cụ nén được chỉ định và không thêm dependency (A6). Nguồn phải nằm trong repo để không mất |
| #67 | (v1.4, điểm 13) `body.page-product { --header-h: 0px; }`. Đặt trên `body`, nên ghi đè giá trị kế thừa từ `<html>` mà JS đặt, không cần đổi JS | Chỉ đặt `scroll-margin-top` ở trang chủ | Header trang chi tiết là static nên không có chiều cao cần bù |
| #68 | (v1.4, điểm 14) `products: []`: ẩn `.filter-bar` và `#product-grid`, hiện `#empty-state` không có nút "Xóa bộ lọc" | Lưới rỗng không có thông báo | Trang không có sản phẩm cần thông báo rõ, không có điều khiển vô nghĩa |
| #69 | (v1.4, điểm 17, 22) Thang cỡ: 13px → 14px (`.chip`, `.sort-select`, `.breadcrumb`, `.variant-label`, `.variant-btn`, `.toast`). 15px → 16px (`.card-price`). 15px → 14px (`.price-original`, giá gạch là thông tin phụ). 12px → 14px (`.site-footer`, theo mục 6.1 mục 7) | Giữ 13px và 15px ngoài thang | 14px là cỡ nhãn tối thiểu cho chữ tương tác. Thang 8 cỡ đầy đủ |
| #70 | (v1.4, điểm 18) Safe-area ngang áp cho `.header-inner`, `.site-footer`, `.cta-bar` (ngoài `.page-wrap`): `max(16px, env(safe-area-inset-left/right))` | Chỉ `.page-wrap` (v1.3) | Header, footer và thanh CTA cũng sát mép khi landscape trên thiết bị có tai thỏ |
| #71 | (v1.4, điểm 19) Touch target 44px thêm `summary` và `select` của bộ lọc trên mobile | Giữ danh sách cũ | Đây là điều khiển chính trên mobile |
| #72 | (v1.4, điểm 21) Ảnh og và hero chỉ dùng 1280×720 (16:9). Bỏ khuyến nghị 1200×630 | Cover-crop về 1200×630 | Không tạo ảnh mới, không thêm bước xử lý. Tỷ lệ 16:9 khác 1,91:1 được ghi nhận, kiểm bằng công cụ debug (A10) |
| #73 | (v1.5, điểm 8) **Chờ xác nhận:** có hoãn `mode: 'space'` và thẻ Không gian sống sang P1 không (P0 `livingSpaces: []`). Mặc định v1.5: giữ trong P0 để không phải làm lại khi chủ shop điền nội dung | Hoãn sang P1 | Đây là quyết định phạm vi của chủ sản phẩm. Giữ trong P0 để không phải làm lại. Đường code đã có test (5.3) |
| #74 | (v1.5, điểm 2) Cờ `js` dùng `<script is:inline>` trong `<head>` (6.0, 6.1 mục 5, 6.4) | `<script>` thường | Astro gom `<script>` thường thành module chạy sau khi parse, nên class `js` có thể đến sau lần render đầu. `is:inline` giữ đúng vị trí. Kiểm bằng `dist/index.html` (mục 9) |
| #75 | (v1.5, điểm 5) Một nguồn cho ảnh hero: `siteConfig.hero.image`, template chỉ đọc biến này. Tên file giữ `hero-living-room.png` (#66) | Hard-code `/hero-living-room.png` trong template (v1.4, 6.1 mục 3) | Đổi cấu hình ở một chỗ. Spec không có tên `.jpg` cho ảnh hero, nên không có xung đột `.jpg`/`.png` để chốt |
| #76 | (v1.5, điểm 4) `.cta-price` và `.cta-context`: `white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0` | Chỉ `text-overflow` và `min-width: 0` (v1.4) | Ellipsis một dòng cần cả `nowrap` và `overflow: hidden`. Hàng 1 luôn một dòng, nên ngưỡng 120px (#59) có nghĩa |
| #77 | (v1.5, điểm 1) Đồng bộ thanh CTA khi đổi biến thể: JS ghi cả `#price-current` và `.cta-price`, `.cta-context`, nhãn Zalo qua `data-cta-zalo`, `data-label-default`, `data-label-oos`; tên biến thể qua `data-variant-name` | Chỉ cập nhật giá, badge, ảnh (v1.4) | Dưới 768px hai vị trí giá cùng hiện, nếu không đồng bộ sẽ lệch. Nhãn Zalo phải đổi theo `isOos` |
| #78 | (v1.5, điểm 3) Cổng pha 4 và mục 8.3 mục 3 chạy `scripts/integration.sh`, script tạo build `empty` rồi `seeded` và gọi `ci-assert.mjs` cho từng build | `npm run build` đơn lẻ kèm `ci-assert.mjs` (v1.4) | `ci-assert.mjs` nhận `<mode>` và `<distDir>` (dòng 6–11), và cần hai build khác trạng thái. `npm run build` một lần không tạo đủ |
| #79 | (v1.5, điểm 6) `FilterItem.effectiveOutOfStock?: boolean`, chỉ là dữ liệu cho test N2, không tham gia lọc giá hay chế độ | Không khai báo trường (v1.4), test N2 dùng trường không tồn tại | Test N2 cần đầu vào có trường này. Quy tắc N2 không đẩy out-of-stock xuống cuối nên trường không ảnh hưởng sắp xếp |
| #80 | (v1.5, điểm 7) Plan có 87 dòng bước `- [ ]` (mẫu neo đầu dòng) và 88 lần khớp `- [ ]` (mẫu không neo; lần thứ 88 là dòng 3, câu hướng dẫn). 0 `- [x]` | Bỏ hẳn số đếm | Giữ số đo được để đối chiếu, nhưng không dựa vào nó để biết trạng thái. Đo ngày 20/12/2026 |

### 8.2. Kết quả review đã xử lý

**Vòng 1 (v1.0 → v1.1):** đã xử lý đầy đủ, xem bản v1.1 trong lịch sử git. Bảng cũ không chép lại ở đây để tránh trùng.

**Vòng 2 (v1.1 → v1.2):** 25 điểm từ hai reviewer độc lập, đã đối chiếu mã nguồn trên nhánh `feat/wood-furniture-redesign`. Bảng vòng 2 vẫn giữ nguyên ở lịch sử git (v1.2). Các điểm vòng 2 được đánh dấu sửa trong 8.1 là #13, #22, #25, #35, #37.

**Vòng 3 (v1.2 → v1.3):** 24 điểm từ reviewer độc lập (điểm 1–24 theo danh sách review), đã đối chiếu mã nguồn.

| Điểm | Vấn đề | Xử lý trong v1.3 |
|---|---|---|
| 1 | Mô hình trạng thái bộ lọc mâu thuẫn | Mục 6.1 mục 5 (state `ActiveFilter`), #25 sửa, #39 |
| 2 | Ảnh chính khi tải trang không có `onerror` | Mục 6.2 (gallery), mục 9, #30. Lưu ý: `ProductCard.astro:13` cũng không có `onerror`, spec thêm mới cho cả hai (mục 6.1, 7) |
| 3 | Logic lọc phải có test tự động | Mục 6.1 mục 5 (`filter.ts`), mục 6.4, #41 (bắt buộc), mục 9 |
| 4 | `--header-h` không có giá trị | Mục 4.2 (đo bằng `ResizeObserver`, bố cục 375px), #40 |
| 5 | Snippet `<details>` và generic | Mục 6.1 mục 5 (`querySelector<HTMLDetailsElement>` và `if (!filterDetails) return;`), #27 |
| 6 | Xung đột `.btn-primary` | Mục 6.3 (`.btn-primary` và `.btn-primary--inverse`), #46 |
| 7 | `<details open>` gây nháy | Mục 6.1 mục 5 (đánh đổi ghi rõ, summary đếm), #42 |
| 8 | Bố cục desktop của bộ lọc | Mục 6.1 mục 5 (`display: contents` từ 768px), #42 |
| 9 | Chip wrap và focus bị cắt | Mục 6.1 mục 5 (`.chip` nowrap, `.chips` padding 4px) |
| 10 | Dòng "Đang xem" khi không có biến thể | Mục 6.2 (thanh CTA), mục 7 |
| 11 | Toast `hidden` và vị trí dưới CTA | Mục 6.2 (toast), #45 |
| 12 | "Rebase lên main" là no-op | Mục 8.3 (sửa thành kiểm lại trước merge) |
| 13 | Thang cỡ chữ 18px và H2 | Mục 4.4 (8 cỡ, H2 22px), #43, #37 sửa |
| 14 | Catalog lỗi làm chip và select không làm gì | Mục 6.1 mục 5 và mục 7, #48 |
| 15 | P0 ship với `livingSpaces: []` | Mục 5.3, mục 7, mục 9 (test qua `filter.test.ts`) |
| 16 | Chip rỗng và không có JS | Mục 6.1 mục 5, mục 7, #49 |
| 17 | Ảnh hero: mô tả chi tiết và trạng thái mood | Mục 2 (bằng chứng ảnh), A3, A12, mục 6.1 mục 3, #47. Mô tả chỉ giữ các chi tiết đã xác nhận |
| 18 | og:image trang chi tiết | Mục 5.4 và mục 6.4 (`[slug].astro:41`), #29 |
| 19 | Token `--accent-text-alt`, `--muted-text-alt` không dùng | Mục 4.1 (đã bỏ), #52 |
| 20 | Contrast `#6b7280` trên `--bg` | Mục 2 hàng 13 (4.43:1 trên `--bg`, không đạt) |
| 21 | Sai lệch nhỏ (hậu tố, số dòng, `[hidden]`) | Mục 6.2 (hậu tố ` (Hết hàng)`), #51. Mục 2 hàng 7 và 6.1 mục 5 (`index.astro:92-93`). Mục 4.2 mục 1 bỏ ràng buộc vị trí, giữ `!important` |
| 22 | Safe-area ngang | Mục 4.4, #50 |
| 23 | Lint, format, không tràn ngang, contrast | Mục 9 (`npm run lint`, `npm run format:check`, `scrollWidth`), #54 |
| 24 | `.btn-primary` cho 404 | Mục 6.3 và #36, #46 (chọn định nghĩa `.btn-primary`) |

**Vòng 4 (v1.3 → v1.4):** 22 điểm từ reviewer, đã đối chiếu mã nguồn và chạy lại script tương phản.

| Điểm | Vấn đề | Xử lý trong v1.4 |
|---|---|---|
| 1 | Hero P0 mâu thuẫn | 5.1, 5.2, 6.1 mục 3, A3, mục 7, mục 9 thống nhất; #56 |
| 2 | Toast dùng `visibility: hidden` | 6.2, mục 9; #57 |
| 3 | Bố cục thanh CTA ở 375px | 6.2 (hai hàng, ngưỡng 120px), 6.3 (`.btn-outline`); #58, #59 |
| 4 | Thứ tự triển khai redesign | 8.5; #61 |
| 5 | Ca kiểm thử `filterAndSort` | 6.1 mục 5 (quy tắc giá, trim), mục 9; #62, #63 |
| 6 | Chú thích `FilterState.query` | 6.1 mục 5; #62 |
| 7 | Số tương phản hero | 4.1, 6.1 mục 3, mục 9; #64, #55 |
| 8 | Viền focus trên hero | 6.1 mục 3, 6.3, mục 9; #60 |
| 9 | Trùng giá ở ≥768px | Xử lý ở điểm 3; #59 |
| 10 | #48 và #49 không nhất quán | 6.1 mục 5, mục 7, mục 9; #65 (thay #49) |
| 11 | Prettier và `docs/superpowers/**` | Mục 9 (bỏ cụm `.md` trong `docs/`) |
| 12 | Nguồn ảnh hero tạm | 4.5, 6.1 mục 3, A6; #66 (thay #18) |
| 13 | `--header-h` trên trang chi tiết | 6.0, 6.4; #67 |
| 14 | Trạng thái `products: []` | 6.1 mục 5, mục 7, mục 9; #68 |
| 15 | Trích dẫn sai | §2 dòng 20 (`ProductCard.astro:13` không có `fetchpriority`), 4.3 (`variant-btn` dòng 365), mục 7 (`catalog.ts:105-106`) |
| 16 | Cách đếm checkbox | §2 dòng 20 và 8.3 (87 dòng `- [ ]`, 88 lần `[ ]`) |
| 17 | Thang cỡ chữ thiếu 13px và 15px | 4.4; #69 |
| 18 | Safe-area ngang | 4.4, 6.2, 6.4; #70 |
| 19 | Touch target thiếu `summary`, `select` | 4.4, mục 9; #71 |
| 20 | Thiếu #44 | 8.1 (#44: bỏ) |
| 21 | Mâu thuẫn 1200×630 và 1280×720 | 5.4; #72 |
| 22 | Toast 13px ngoài thang | 4.4 (ánh xạ 13px → 14px); #69 |

Ngoài danh sách trên, v1.4 sửa thêm: (a) 4.1, 6.1 mục 3 và #20, #55 ghi lớp phủ 0,65 là không đạt AA. Đo lại: 4,74:1, vẫn đạt ngưỡng 4,5:1. Lý do chọn 0,70 nay là biên an toàn, không phải để đạt AA. (b) 6.3 ghi "xem #25" sai, sửa thành "xem mục 2, dòng 25". (c) §2 dòng 20 và 8.3 ghi "88 checkbox", sửa thành 87 dòng.

**Ghi chú về điểm 2 và điểm 17:** reviewer nêu `ProductCard` có `onerror` để làm mẫu. Kiểm tra cho thấy `ProductCard.astro:13` không có `onerror`, nên spec thêm nó như yêu cầu mới, không phải cú pháp sẵn có. Về ảnh hero, spec chỉ giữ các chi tiết đã xác nhận bằng mắt (phòng khách cổ điển, sofa nhung, lò sưởi đá cẩm thạch, cửa sổ khung gỗ, không có người) và không thêm chi tiết nào khác.

**Vòng 5 (v1.4 → v1.5):** 8 điểm từ reviewer, đã đối chiếu mã nguồn. Không có điểm nào bị bác bỏ hoàn toàn; điểm 5 bị sửa một phần vì một khẳng định sai.

| Điểm | Vấn đề | Xử lý trong v1.5 |
|---|---|---|
| 1 | Thanh CTA không đồng bộ khi đổi biến thể | **Đúng.** `san-pham/[slug].astro:195-233` chỉ ghi `#price-current`, giá gạch, badge, badge hết hàng, ảnh. Đã sửa 6.2 mục "Chọn biến thể", #77 |
| 2 | Cờ `js` cần `is:inline` | **Đúng.** `BaseLayout.astro` hiện không có script nào trong `<head>`. Đã sửa 6.0, 6.1 mục 5, 6.4, #74, thêm bước kiểm `dist/index.html` (mục 9) |
| 3 | Cổng pha 4 cần hai build | **Đúng.** `scripts/integration.sh:109-121` build `empty`, rồi `seeded` sau seed D1, và chạy `ci-assert.mjs` cho từng bản. `ci-assert.mjs:6-11` nhận `<mode>` và `<distDir>` từ argv. Đã sửa 8.3 mục 3, 8.5 pha 4, #78 |
| 4 | `.cta-price` và `.cta-context` cần `nowrap` | **Đúng.** Đã sửa 6.2 hàng 1, #76. Bổ sung `overflow: hidden` vì ellipsis một dòng cần cả hai |
| 5 | Một nguồn cho ảnh hero; chốt `.jpg` hay `.png` | **Một phần đúng.** Hard-code `/hero-living-room.png` trong 6.1 mục 3 là đúng và đã sửa (#75). **Sai** ở chỗ `.jpg`: spec không có tên file `.jpg` nào cho ảnh hero (grep `jpg`/`jpeg` chỉ thấy ở A6, A10, §7 và các dòng #18, #66). Giữ `.png` theo #66 |
| 6 | `FilterItem` thiếu `effectiveOutOfStock` | **Đúng.** Đã thêm vào interface và quy tắc 6.1 mục 5, #79 |
| 7 | Đếm checkbox sai | **Một phần đúng.** Mẫu neo đầu dòng cho 87 dòng bước, đúng như v1.4 ghi. Mẫu không neo cho 88 vì dòng 3 của plan (câu hướng dẫn) chứa `- [ ]`. v1.5 ghi cả hai số (§2 dòng 20, 8.3, #80). Lời giải thích ban đầu của v1.5 ("cả hai mẫu đều cho 88 nên không có dòng khác khớp") là sai và đã sửa |
| 8 | Hoãn `mode: 'space'` sang P1 | **Không đổi thiết kế.** Theo yêu cầu, giữ trong P0 và thêm #73 "Chờ xác nhận" với mặc định v1.5 |

### 8.3. Phần còn lại của plan `engineering-hardening`

**Đã có trên `main` (đã kiểm bằng `git merge-base --is-ancestor`):**
- Commit `0c436dc` (`feat(storefront): image dimension attributes`), `eba98bc` (env, sitemap, robots), `d60a67e` (spec và plan). Cả ba đều là tổ tiên của `origin/main` và `HEAD`.
- Artifact từ plan: `.github/workflows/ci.yml`, `.nvmrc`, `.gitattributes`, `.prettierrc.json` (cùng `.prettierignore`), `scripts/ci-assert.mjs`.
- Thuộc tính ảnh trên `main`: `ProductCard.astro:13` (`width="400" height="400" loading="lazy" decoding="async"`), `san-pham/[slug].astro:60-68` (`width="840" height="840" fetchpriority="high" decoding="async"` và thumbnail `width="64"`).

**Chưa xác minh:** plan `docs/superpowers/plans/2026-12-19-engineering-hardening.md` có 87 dòng bước `- [ ]` và 88 lần khớp `- [ ]` (dòng 3 là câu hướng dẫn, #80), 0 `- [x]`. Checkbox không đáng tin làm bằng chứng. Cần đối chiếu từng task với `git log` và file thực tế trước khi coi là xong.

**Thứ tự triển khai:**
1. **Không cần rebase** nếu `origin/main` vẫn ở `0398961` (merge-base của nhánh). Bước này là no-op hiện tại. Kiểm lại `origin/main` ngay trước khi merge, vì lịch sử remote từng bị viết lại (force-push ngày 19/12/2026). Nếu `origin/main` đã tiến, rebase lên nó.
2. Giữ nguyên các thuộc tính ảnh (`width`, `height`, `fetchpriority`, `decoding`, `loading`). `scripts/ci-assert.mjs` (dòng 69, 78) kiểm tra các chuỗi này.
3. Sau khi có thay đổi, chạy `npm run lint`, `npm run format:check`, `npm run check`, `npm test` (storefront), rồi `scripts/integration.sh` (#78) để xác nhận thuộc tính còn đủ trên hai build `empty` và `seeded`.

### 8.4. Trạng thái phê duyệt

- Bản nháp gốc ghi `APPROVED` dựa trên vai trò mô phỏng (Constraint Guardian, User Advocate, Integrator). Không phải phê duyệt của chủ shop.
- Trạng thái hiện tại: **Chờ duyệt**. Giữ nguyên qua v1.5.
- Chưa có builder check độc lập (subagent đọc spec như người xây dựng). Nên chạy trước khi tiến tới `writing-plans`.

---

### 8.5. Thứ tự triển khai redesign (v1.4, #61)

Mỗi pha phải qua cổng trước khi sang pha sau. Cổng chung: `npm run check`, `npm test` (trong `storefront/`), `npm run lint`, `npm run format:check` (root).

1. **Pha 1, nền CSS:** `[hidden] { display: none !important; }`, token mới (4.1), thang cỡ chữ và khoảng cách (4.4), `prefers-reduced-motion`, `:focus-visible`. Cổng: cổng chung pass.
2. **Pha 2, `site.config.ts`:** `interface SiteConfig` và bỏ `as const` (5.1). Cổng: cổng chung pass, không lỗi TS2367.
3. **Pha 3, `lib/filter.ts` và `filter.test.ts`:** viết test đỏ trước theo mục 9, sau đó viết hàm cho xanh. Cổng: `npm test` pass và đủ mọi ca của mục 9.
4. **Pha 4, `BaseLayout`, `ProductCard`, `ShareButton`:** `viewport-fit=cover`, `pageClass`, `--header-h`, script `<script is:inline>` `js` trong `<head>` (#74), `html:not(.js) .filter-bar`, `onerror` của thẻ, toast `role="status"` luôn trong DOM. Cổng: cổng chung và `scripts/integration.sh` pass (#78). Script này tạo hai build (`empty`, rồi `seeded` sau khi seed D1 local) và gọi `node scripts/ci-assert.mjs <empty|seeded> <dist>` cho từng build. `npm run build` một lần không đủ. Thêm: `dist/index.html` có thẻ `js` trong `<head>` (mục 9).
5. **Pha 5, `index.astro`:** chip, bộ lọc, empty state, nối `lib/filter.ts`. Cổng: cổng chung và kiểm tay các mục lọc trong mục 9.
6. **Pha 6, `san-pham/[slug].astro`, `404.astro`, placeholder SVG, favicon:** thanh CTA hai hàng, `.btn-outline`, `onerror` ảnh chính, `isOos`. Cổng: cổng chung và đo `.cta-bar` ở 375px (≤ 120px).
7. **Pha 7, hero (chỉ khi Q2 được duyệt):** `hero-living-room.png`, `hero.title` và `hero.image` trong `site.config.ts`, `defaultOgImage`. Cổng: cổng chung và các mục hero, og:image trong mục 9.

Pha 1 đến 6 ship được khi Q2 chưa duyệt. Pha 7 là tùy chọn.

---

## 9. Checklist kiểm thử khi triển khai

**Build và chất lượng mã (chạy trong `storefront/` và root, khớp CI `.github/workflows/ci.yml:9-52`)**
- [ ] Root: `npm run lint` (`eslint .`) pass (v1.3, CI dòng 19).
- [ ] Root: `npm run format:check` pass (Prettier). `docs/superpowers/**` nằm trong `.prettierignore`, nên spec không nằm trong kiểm này. Nếu muốn format spec, làm bước riêng (v1.4, CI dòng 20).
- [ ] `npm run check` trong `storefront/` (`astro check`) pass, không lỗi TS2367 (quyết định #19).
- [ ] `npm test` trong `storefront/` (`vitest run`) pass, gồm `filter.test.ts` và `catalog.test.ts`.
- [ ] `npm run build` trong `storefront/` chạy sạch khi đủ 3 biến môi trường (`WORKER_API_URL`, `BUILD_API_KEY`, `SITE_URL`).
- [ ] Thiếu một trong 3 biến thì build fail (đúng hành vi fail-closed).
- [ ] `catalog.json` tải được, không có sản phẩm `hidden`.
- [ ] `grep` HTML build xác nhận `width`, `height`, `fetchpriority`, `decoding` còn trên ảnh chính và thumbnail (mục 8.3, `scripts/ci-assert.mjs`).
- [ ] `scripts/integration.sh` pass, gồm hai build `empty` và `seeded` đều qua `ci-assert.mjs` (#78).
- [ ] `dist/index.html`: thẻ `<script is:inline>` chứa `classList.add('js')` nằm trong `<head>`, không có `type="module"` hay `src` (#74).
- [ ] Chuỗi `/hero-living-room.png` chỉ xuất hiện trong `storefront/src/site.config.ts` (`grep` trong `storefront/src`, #75).

**Test tự động bắt buộc: `storefront/src/lib/filter.test.ts` (v1.3, quyết định #41)**
- [ ] `normalizeVi`: `ban an` khớp `Bàn ăn`.
- [ ] `priceInBucket`: 10.000.000 thuộc `10–20 triệu`, không thuộc `3–10 triệu`. Ranh giới `[min, max)` đúng ở cả hai đầu.
- [ ] `filterAndSort` với query `zzzzz`: kết quả rỗng.
- [ ] Sắp xếp `price_asc` / `price_desc` khi hai sản phẩm bằng giá: thứ tự theo `sort_order` rồi `updated_at` giảm dần.
- [ ] `category_id === null`: chỉ xuất hiện ở `mode: 'all'`, không ở `mode: 'category'` hay `mode: 'space'`.
- [ ] `mode: 'space'` với `categoryIds` gồm nhiều danh mục: lọc đúng tập đó (bao gồm trường hợp `livingSpaces` chưa có dữ liệu thật, P0).
- [ ] `mode: 'category'`: chỉ lấy đúng một danh mục.
- [ ] Tổ hợp AND (#63): `mode: 'category'` + `price: '3to10'` + `query: 'ban'` chỉ trả sản phẩm thỏa cả ba điều kiện.
- [ ] Out-of-stock (#63, N2): item có thêm `effectiveOutOfStock: true` không bị đẩy xuống cuối; thứ tự theo `sort_order` và giá giữ nguyên.
- [ ] Biên giá (#63): `priceInBucket(3000000, 'lt3')` là false và `priceInBucket(3000000, '3to10')` là true; `priceInBucket(20000000, '10to20')` là false và `priceInBucket(20000000, 'gte20')` là true; `priceInBucket(x, 'all')` luôn true.
- [ ] `normalizeVi('Đèn bàn')` trả `den ban` (`Đ` hoa thành `d`).
- [ ] Query `''` và `'   '` trả toàn bộ sản phẩm. Query có khoảng trắng đầu hoặc cuối được trim (#62).

**Lọc và tìm kiếm (kiểm tay trên DOM, chạy sau khi `filter.test.ts` pass)**
- [ ] Gõ `ban an` (không dấu) và `zzzzz`: với `zzzzz`, `#empty-state` hiện đúng và **0** `.product-card` hiển thị trong DOM.
- [ ] Nút "Xóa bộ lọc" đưa `activeFilter` về `mode: 'all'`, giá về `Tất cả`, sắp xếp về `Mặc định` và xóa ô tìm kiếm.
- [ ] Chip: bấm chip danh mục thì chỉ chip đó có `aria-pressed="true"`. Bấm `Tất cả` reset. Nhãn "Đang lọc" đúng.
- [ ] Thẻ Không gian sống (khi `livingSpaces` không rỗng): không chip nào sáng, có nhãn "Đang lọc: {tên}" kèm nút xóa, chỉ lọc đúng `categoryIds`.
- [ ] Tóm tắt `<details>` hiện "(N)" đúng số bộ lọc đang bật (chế độ, giá, sắp xếp).
- [ ] `<details>` mở trên desktop và đóng mặc định trên mobile. Đổi kích thước cửa sổ thì trạng thái đồng bộ. Ghi nhận nháy layout ở mobile (#42).
- [ ] Desktop (≥768px): `.filter-details` là `display: contents`, chip và hai select cùng hàng. Kiểm trên Chrome và Safari.
- [ ] Chip không có sản phẩm bị ẩn (#49).
- [ ] Lưới: 2 cột (< 768px), 3 cột (≥ 768px), 4 cột (≥ 1024px).
- [ ] **Catalog lỗi:** chặn `/catalog.json` (DevTools) và tải lại: `.filter-bar` và `#khong-gian` ẩn, lưới SSR vẫn đủ sản phẩm (#48).
- [ ] **Tắt JS:** `.filter-bar` ẩn (`html:not(.js)`), lưới SSR vẫn đủ sản phẩm (#65).
- [ ] **Danh mục rỗng (`products: []`):** `.filter-bar` và `#product-grid` ẩn, `#empty-state` hiện không có nút "Xóa bộ lọc" (#68).

**Ảnh lỗi (v1.3, mục 6.1 và 6.2)**
- [ ] Ảnh sản phẩm ở lưới trả 404 (lần tải đầu): thẻ hiện placeholder một lần, không lặp.
- [ ] Ảnh chính trang chi tiết trả 404 ngay khi tải trang (lần tải đầu): hiện placeholder một lần, không lặp (kiểm markup SSR có `onerror`).
- [ ] Đổi biến thể hoặc thumbnail sang URL trả 404: vẫn có fallback, không lặp (#30).
- [ ] Hai trường hợp trên đều không để `onerror` trở thành vòng lặp (`this.onerror=null` trước khi gán `src`).

**Trang chi tiết**
- [ ] Chọn biến thể cập nhật đúng giá, badge giảm giá, badge `Hết hàng`, ảnh chính, thumbnail active và dòng "Đang xem".
- [ ] Biến thể hết hàng: nút Zalo là "Hỏi khi có hàng", chữ `--muted-text`, không có `opacity`, vẫn bấm được, hậu tố ` (Hết hàng)` (#51).
- [ ] Sản phẩm `out_of_stock` có biến thể `active`: vẫn hiện `Hết hàng` (product thắng).
- [ ] Sản phẩm không có biến thể: không có Variant Selector, không có dòng "Đang xem", không lỗi.
- [ ] Trang không có ảnh, không có mô tả: không lỗi, section đúng.
- [ ] Header không sticky trên trang chi tiết (`body.page-product`).

**Thanh CTA (đo thực tế)**
- [ ] Dưới 768px: một `.cta-bar` duy nhất, `position: fixed`. Trong DOM không có nút Gọi hay Zalo thứ hai.
- [ ] Từ 768px: `.cta-bar` là `static`, nằm dưới chọn biến thể.
- [ ] **375px:** giá, dòng "Đang xem" và hai nút 44px nằm gọn. **Ghi chiều cao đo được** của `.cta-bar` vào báo cáo. Ngưỡng: ≤ 120px (#59).
- [ ] Đổi biến thể ở 375px: `#price-current` và `.cta-price` cùng một giá; nhãn nút Zalo đổi thành "Hỏi khi có hàng" khi hết hàng và trở lại "Nhắn Zalo" khi còn hàng; `href` không đổi (#77). Hàng 1 luôn một dòng, giá dài bị cắt bằng ellipsis (#76).
- [ ] Thanh CTA không che footer hay bảng thông số. `body.page-product` có `padding-bottom: var(--cta-h)`.
- [ ] Toast không đè thanh CTA ở 375px (toast nằm trên thanh CTA, `bottom: calc(var(--cta-h) + 16px)`).
- [ ] Safari iOS và Zalo in-app (Android và iOS): thanh CTA đúng vị trí nhờ `env(safe-area-inset-bottom)`.
- [ ] Hotline hoặc Zalo trống: nút đó ẩn. Cả hai trống: `.cta-bar` ẩn.

**Header và bố cục (v1.3)**
- [ ] Ở 375px: `--header-h` được JS ghi bằng `ResizeObserver`, giá trị đo được ghi vào báo cáo (mục 4.2).
- [ ] `scrollWidth <= clientWidth` (không tràn ngang) ở **375px và 414px**, trên: trang chủ, trang chi tiết có tên sản phẩm dài, trang 404 và trạng thái empty state. Ghi kết quả từng trang (v1.3, điểm 23).
- [ ] Safe-area ngang (landscape tai thỏ): `.page-wrap`, `.header-inner`, `.site-footer`, `.cta-bar` có đệm `max(16px, env(safe-area-inset-left/right))` (#50, #70).

**Liên hệ và chia sẻ**
- [ ] Gọi điện dùng `tel:+84386407120`, hiển thị `0386 407 120`.
- [ ] Zalo mở `https://zalo.me/0386407120`.
- [ ] Chia sẻ: có `navigator.share` thì dùng; không có thì copy và hiện toast đúng ("Đã sao chép liên kết" hoặc "Không thể sao chép liên kết").
- [ ] **Toast (v1.3):** `<div role="status">` có trong DOM khi tải trang. Sau khi bấm chia sẻ, toast có class `.toast--visible` và nội dung đổi bằng `textContent`. Sau 2,5 giây thì ẩn lại. Kiểm tay bằng trình đọc màn hình (NVDA trên Windows hoặc VoiceOver trên iOS/macOS): bấm Chia sẻ và xác nhận thông báo được đọc. Đây là kiểm thủ công, không tự động (v1.4, #57).

**Trợ năng và tương phản**
- [ ] `aria-pressed` đúng trên chip, nút biến thể, thumbnail.
- [ ] `:focus-visible` nhìn thấy được trên chip, nút, CTA, select, ô tìm kiếm. Trên hero, focus dùng `--on-primary` và đo được ≥ 3:1 trên lớp phủ 0,70 (#60).
- [ ] **Tương phản (v1.3, #54):** script inline (không lưu vào repo) tính lại các cặp ở mục 4.1 và lớp phủ hero. Kết quả phải khớp bảng: `--primary` trên `--bg` 14.06:1; `--muted-text` trên `--bg` 6.03:1; `--muted-text` trên `--secondary` 4.98:1; `--on-primary` trên lớp phủ 0,70 khoảng 5,5:1, trên 0,65 khoảng 4,7:1. Mọi cặp chữ phải đạt ngưỡng 4,5:1 (#64). Ghi kết quả vào báo cáo.
- [ ] Chữ không dùng `--muted` hoặc `--accent`.

**Hình ảnh và SEO**
- [ ] Hero: khi `hero.title` và `hero.image` đều rỗng (P0 mặc định), không có `.hero` trong DOM, và trang chủ có đúng một H1 là `siteConfig.name` (#56). Khi có `hero.image`: `alt` đúng, `fetchpriority="high"`, không lazy, `aspect-ratio` cố định, không CLS. Khi có title nhưng không có ảnh: nền `--secondary`, chữ `--primary`, không lỗi layout.
- [ ] `og:image` của trang chủ là `/placeholder-product.svg` ở P0 (A12). Sau khi Q2 duyệt, là `hero-living-room.png`. Kiểm tra bằng công cụ debug của Facebook hoặc tương đương, và ghi nhận với Zalo nếu có thể (A10).
- [ ] `og:image` của sản phẩm chưa có ảnh là `siteConfig.defaultOgImage` (không phải `PLACEHOLDER_IMAGE` trực tiếp, nhưng cùng giá trị ở P0).
- [ ] Favicon hiển thị đúng nền `--primary`.
- [ ] Ảnh mood (hero) chỉ được đưa vào khi chủ shop đã xem và xác nhận (Q2).

**Không gian sống**
- [ ] Khi `livingSpaces: []`: section và link nav `#khong-gian` đều ẩn. Trang vẫn dùng được.

---

## 10. Câu hỏi mở (cần chủ shop trả lời trước khi go-live)

- **Q1.** Tagline, mô tả, eyebrow, tiêu đề, phụ đề và nhãn CTA của hero đang để trống (#53). Chủ shop cung cấp nội dung nào? Nếu không cung cấp, hero không render và trang chủ chỉ có tên shop làm H1 (#56).
- **Q2.** Ảnh phòng khách: chủ shop có quyền sử dụng không, và có chấp nhận phong cách này cho trang chủ không? Đây là ảnh mood, không phải ảnh sản phẩm của shop. Nếu không duyệt, P0 giữ hero rỗng và og:image SVG (#47).
- **Q3.** Ảnh hero hiện 1280×720 px, dưới 1600 px ngang. Có bản gốc độ phân giải cao hơn không? Nếu không, chấp nhận 1280 px cho P0.
- **Q4.** Địa chỉ, giờ mở cửa, câu chuyện thương hiệu, cam kết dịch vụ để trống và ẩn. Chủ shop muốn bổ sung khi nào?
- **Q5.** Favicon đổi nền sang `--primary` (quyết định #14). Chủ shop có muốn giữ logo cũ không?

---

## 11. Ghi chú về nguồn bằng chứng

- Mọi khẳng định về mã nguồn trong mục 2 đã đối chiếu với nhánh `feat/wood-furniture-redesign` bằng `sed`, `grep`, `git merge-base`, `git merge-base --is-ancestor`. Số dòng là số dòng hiện tại.
- Tỷ lệ tương phản tính bằng công thức WCAG 2.1 bằng script inline (không lưu vào repo). Với lớp phủ hero, tính bằng alpha composite trên nền trắng `#FFFFFF` (trường hợp xấu nhất). Kiểm lại ở v1.4: `#6b7280` đạt 4,83:1 trên trắng và 4,43:1 trên `#f5f5f5`; `--on-primary` trên lớp phủ 0,70 đạt khoảng 5,5:1 (5,52 khi làm tròn từng kênh 8-bit, 5,55 khi không làm tròn); trên 0,65 đạt khoảng 4,7:1; viền `--primary` trên lớp phủ 0,70 đạt 2,67:1.
- Kích thước ảnh hero (1280×720, 1.414.209 byte) đọc từ IHDR và kích thước file, không phải từ công cụ xem ảnh. Các chi tiết nội dung ảnh không được xác nhận chi tiết nên không đưa vào spec.
- Các điểm dựa trên kiến thức nền (quy ước og:image, `navigator.share` trong Zalo in-app, hành vi `<details>`, `ResizeObserver`, `env(safe-area-inset-*)`) chưa kiểm chứng trên thiết bị thật. Đây là lý do có checklist và giả định A7, A10, A11, A12.
- Chưa chạy `npm run build`, `npm run check`, `npm test`, `npm run lint`, `npm run format:check`. Đây là bước triển khai, không thuộc phạm vi spec.
