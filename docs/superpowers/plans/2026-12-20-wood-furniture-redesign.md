# Plan triển khai: Redesign Storefront Gỗ — Xưởng Gỗ Sơn Hải

**Spec:** `docs/superpowers/specs/2026-12-20-wood-furniture-redesign-design.md` (v1.5). Spec là nguồn quyết định. Plan này chỉ nêu cách làm, không đổi quyết định nào trong spec mục 8.1.
**Nhánh:** `feat/wood-furniture-redesign` (HEAD `5d27f00`)
**Căn cứ:** `origin/main` = `0398961` = merge-base của nhánh (đo 20/12/2026).
**Phiên bản:** v1.5 (sửa theo review của v1.4 ở commit `f54de3f`; đối chiếu ở mục 9).
**Trạng thái:** Chưa thực thi. Spec v1.5 vẫn Chờ duyệt (spec 8.4), chưa có builder check độc lập.

---

## 1. Mục tiêu và phạm vi

- Thực thi redesign theo spec v1.5, đúng 7 pha của spec mục 8.5.
- Mỗi pha qua cổng riêng trước khi sang pha sau.
- Ngoài phạm vi: thêm dependency, Tailwind, sửa `worker/**`, sửa `storefront/src/lib/catalog.ts` và `env.ts` (spec mục 6.4), tạo ảnh mới, viết slogan hay nội dung marketing, đồng bộ bộ lọc lên URL, push, merge vào `main`.
- Quy ước đường dẫn trong plan: `storefront/...` là đường dẫn từ root repo.

---

## 2. Điều kiện tiên quyết

### 2.0 Điều kiện bắt đầu

Căn cứ: review v1.3 (`9a97374`) cho kết quả **NEEDS REVISION**; điều phối xác nhận pha 1 và pha 3 được phép bắt đầu theo review này. Review v1.2 (`c8978a6`) trước đó là READY WITH MINOR EDITS và không còn là căn cứ.

- **Pha 1 và pha 3: được phép bắt đầu ngay** theo review v1.3. Không chờ Q1 đến Q5 (spec mục 10). Q1 đến Q5 chỉ chặn go-live.
- **Pha 4: chưa được bắt đầu** cho đến khi cả ba điều kiện đúng: (a) D30 được ghi đúng (có trong mục 3); (b) gate pha 4 đã tách như mục 2.6b (chỉ kiểm thứ có ở pha 4); (c) reviewer xác nhận plan v1.4.
- **Pha 6: chưa được bắt đầu** cho đến khi (a) reviewer xác nhận plan v1.5, và (b) chủ sản phẩm quyết **ngưỡng `.cta-bar`** (mục 3a, D31). **Chờ D31 trước khi bắt đầu pha 6**: không ai bắt đầu pha 6 khi ngưỡng chưa có.
- **Pha 5: được làm trên nhánh khi `integration.sh` chưa đạt #78**, với điều kiện không merge `main` trước khi #78 đạt (D32, mục 3a). Đây là lựa chọn quy trình, chờ điều phối xác nhận.
- **Pha 2, 4, 5, 6:** mỗi pha chỉ bắt đầu khi pha trước đã xong và cổng của pha đó đạt, trừ pha 5 theo D32.
- Spec v1.5 vẫn ở trạng thái **Chờ duyệt** (spec 8.4). Plan không coi spec là đã duyệt. Chủ sản phẩm xác nhận spec và các mục ở mục 3a trước khi merge vào `main` (mục 8).
- Pha 7 chỉ làm khi Q2 được duyệt (spec 8.5).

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

### 2.3 Baseline (đo 20/12/2026, trong phiên lập plan v1.2)

| Gate | Lệnh | Kết quả đo |
|---|---|---|
| Lint | `npm run lint` (root) | exit 0, không báo lỗi |
| Format | `npm run format:check` (root) | exit 0 |
| Astro check | `npm run check` (`storefront/`) | exit 0, 0 errors, 0 warnings, 1 hint: `ShareButton.astro:30` (`document.execCommand` deprecated) |
| Test | `npm test` (`storefront/`) | 3 file, 19 test đều pass |

Lưu ý về nguồn số đo: bảng này là kết quả chạy lại trong phiên lập plan v1.2 (4 lệnh, cùng commit `7728f29`). Không phải số ghi lại từ phiên trước. Khi thực thi, chạy lại 4 lệnh trước pha 1 và ghi kết quả mới vào báo cáo.

Quy tắc cổng chung cho mọi pha:
- Bốn lệnh trên đều exit 0.
- Số test không giảm so với pha trước. Pha 3 thêm test mới.
- Số hint không tăng. Hint `execCommand` có sẵn, không thuộc phạm vi gỡ, vẫn được giữ.

Ghi chú: memory cũ của repo ghi có một lỗi lint thật cần sửa. Đo lại trên nhánh này: `npm run lint` exit 0 và không báo lỗi. Plan không giả định lỗi đó tồn tại và không có bước sửa lint. Nếu lint báo lỗi khi thực thi, dừng và ghi lại.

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

Script này (127 dòng, đếm bằng `grep -c '' scripts/integration.sh`; `wc -l` cho 126 vì dòng cuối không có newline, `scripts/integration.sh:1-127`):
- Backup `worker/wrangler.toml`, `worker/.dev.vars`, `storefront/.env` (`scripts/lib/integration-files.sh`), ghi đè tạm, và khôi phục khi thoát.
- Chạy `wrangler dev` cổng `8787`.
- Build không có `BUILD_API_KEY` và kỳ vọng build thất bại (fail-closed, `integration.sh:97-107`).
- Build `empty`, rồi `node scripts/ci-assert.mjs empty storefront/dist` (`integration.sh:109-113`).
- Seed D1 local, build `seeded`, rồi `node scripts/ci-assert.mjs seeded storefront/dist` (`integration.sh:115-121`).
- Chạy `npm run restore:drill` trong `worker/` (`integration.sh:123-125`).

Vai trò trong cổng: `integration.sh` là cổng pha 4 theo mục 4 (chạy local trên Git Bash hoặc job CI `integration`, exit 0). `gate.sh` (mục 2.6b) chỉ là kiểm bổ sung.

Điều kiện trước khi chạy:
- Không có `wrangler dev` nào đang giữ cổng `8787`.
- Ba file ở trên không có thay đổi chưa commit.

Sau khi script kết thúc, `storefront/dist/` là bản `seeded`. Kiểm: `grep -c "Áo thun cotton" storefront/dist/san-pham/ao-thun/index.html` phải ≥ 1.

Trên Windows, nếu script bị ngắt giữa chừng, kiểm `git status`. Nếu còn `*.integration-bak` hoặc `wrangler.toml` lạ, khôi phục bằng cách đối chiếu với `git` trước khi làm tiếp.

### 2.6 Stub catalog cho các trạng thái kiểm tay (ngoài repo, không commit)

Dùng để kiểm trạng thái rỗng và giá theo bucket mà không cần seed D1. File nằm ngoài repo, đường dẫn `D:/scratch/catalog-stub.mjs`. Nội dung đầy đủ (đã chạy thử cả bốn mode, trả JSON đúng, và trả `401` khi sai key):

```js
// Stub API ngoài repo, chỉ để kiểm tra phía storefront. Không commit.
// Chạy: STUB_MODE=<mode> node D:/scratch/catalog-stub.mjs   (cổng 8790)
import http from 'node:http';

const MODE = process.env.STUB_MODE ?? 'empty';
const PORT = 8790;
const KEY = 'stub-key';
const GEN = '2026-12-19T00:00:00.000Z';

const cat = (id, name, slug, sort_order) => ({ id, name, slug, sort_order });
const prod = (o) => ({
  description: '', status: 'active', updated_at: GEN, original_price: null,
  images: [], specs: [], variants: [], ...o,
});
const img = (id, pid, n, sort_order) => ({
  id, r2_key: `products/${n}.jpg`, url: `https://media.example.test/products/${n}.jpg`, sort_order,
});
const variant = (id, name, price, original_price, status, sort_order) => ({
  id, name, price, original_price, r2_key: null, image_url: null, status, sort_order,
});

// Dữ liệu seeded khớp worker/test/fixtures/seed.sql (sản phẩm hidden đã bị loại như publish).
const SEEDED = {
  categories: [cat('cat-ao', 'Áo', 'ao', 0), cat('cat-phu-kien', 'Phụ kiện', 'phu-kien', 1)],
  products: [
    prod({
      id: 'prod-ao-thun', slug: 'ao-thun', name: 'Áo thun cotton', category_id: 'cat-ao',
      base_price: 150000, original_price: 200000, description: 'Áo thun cotton 100%, form rộng.',
      sort_order: 0,
      images: [img('img-ao-1', 'prod-ao-thun', 'seed-ao-1', 0), img('img-ao-2', 'prod-ao-thun', 'seed-ao-2', 1)],
      specs: [{ id: 'spec-ao-1', label: 'Chất liệu', value: 'Cotton 100%', sort_order: 0 }],
      variants: [
        variant('var-ao-do-m', 'Đỏ - M', 150000, 200000, 'active', 0),
        variant('var-ao-xanh-l', 'Xanh - L', 140000, 200000, 'active', 1),
      ],
    }),
    prod({
      id: 'prod-mu', slug: 'mu-luoi-trai', name: 'Mũ lưỡi trai', category_id: 'cat-phu-kien',
      base_price: 90000, description: 'Mũ vải kaki.', sort_order: 1,
      images: [img('img-mu-1', 'prod-mu', 'seed-mu-1', 0)],
      variants: [variant('var-mu-den', 'Đen', 90000, null, 'out_of_stock', 0)],
    }),
  ],
};

const MODES = {
  empty: { categories: [], products: [] },
  seeded: SEEDED,
  // Trạng thái biên cho kiểm tay (spec mục 9).
  edge: {
    categories: SEEDED.categories,
    products: [
      prod({
        id: 'p-het-hang', slug: 'het-hang-co-bien-the', name: 'Ghế gỗ hết hàng', category_id: 'cat-ao',
        base_price: 100000, description: 'Mô tả ghế.', status: 'out_of_stock', sort_order: 0,
        variants: [variant('v-nau', 'Nâu', 100000, null, 'active', 0)],
      }),
      prod({
        id: 'p-khong-anh', slug: 'khong-anh-mo-ta', name: 'Sản phẩm không ảnh', category_id: 'cat-phu-kien',
        base_price: 200000, description: '', sort_order: 1,
      }),
    ],
  },
  'edge-long': {
    categories: SEEDED.categories,
    products: [
      prod({
        id: 'p-dai', slug: 'ten-dai-khong-khoang-trang', name: 'AAAAAAAAAABBBBBBBBBBCCCCCCCCCCDDDDDDDDDDEEEEEEEEEEFFFFFFFFFFGGGGGG',
        category_id: 'cat-ao', base_price: 100000,
        description: 'Mô tả có URL dài: https://xuong-go-son-hai.example.test/san-pham/ban-go-soi-tu-nhien-phien-ban-gioi-han-2026/chi-tiet?ma=ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&utm_source=zalo&utm_medium=share',
        sort_order: 0,
      }),
    ],
  },
  'no-products': {
    categories: [cat('cat-trong', 'Danh mục trống', 'danh-muc-trong', 0)],
    products: [],
  },
  'sparse-category': {
    categories: [cat('cat-a', 'Có hàng', 'co-hang', 0), cat('cat-b', 'Chưa có hàng', 'chua-co-hang', 1)],
    products: [prod({ id: 'p-a', slug: 'san-pham-a', name: 'Sản phẩm A', category_id: 'cat-a', base_price: 150000 })],
  },
  'price-spread': {
    categories: [cat('cat-a', 'Có hàng', 'co-hang', 0)],
    products: [
      prod({ id: 'p-5', slug: 'gia-5-trieu', name: 'Bàn 5 triệu', category_id: 'cat-a', base_price: 5000000 }),
      prod({ id: 'p-12', slug: 'gia-12-trieu', name: 'Bàn 12 triệu', category_id: 'cat-a', base_price: 12000000, sort_order: 1 }),
      prod({ id: 'p-25', slug: 'gia-25-trieu', name: 'Bàn 25 triệu', category_id: 'cat-a', base_price: 25000000, sort_order: 2 }),
    ],
  },
};

http
  .createServer((req, res) => {
    if (req.url !== '/api/build/catalog') { res.writeHead(404).end(); return; }
    if (req.headers['x-api-key'] !== KEY) { res.writeHead(401).end(); return; }
    const body = MODES[MODE];
    if (!body) { res.writeHead(500).end(`unknown STUB_MODE=${MODE}`); return; }
    res.writeHead(200, { 'content-type': 'application/json', 'x-stub-mode': MODE });
    res.end(JSON.stringify({ version: 1, generated_at: GEN, ...body }));
  })
  .listen(PORT, '127.0.0.1', () => console.log(`stub mode=${MODE} port=${PORT}`));
```

Cách dùng:
1. Chạy `STUB_MODE=<mode> node D:/scratch/catalog-stub.mjs`. Cổng `8790`.
2. Kiểm nhanh: `curl -s -H "x-api-key: stub-key" http://127.0.0.1:8790/api/build/catalog` trả JSON. Không có header hoặc sai key trả `401`.
3. Build trong `storefront/`: `WORKER_API_URL=http://127.0.0.1:8790 BUILD_API_KEY=stub-key SITE_URL=https://shop.example.test npm run build`. Xem bằng `npx astro preview`.

| `STUB_MODE` | Dữ liệu | Dùng để kiểm |
|---|---|---|
| `empty` | 0 danh mục, 0 sản phẩm | Trang rỗng: `#empty-state` hiện thông báo, không có nút (spec #68). Cũng là mode của `ci-assert empty` |
| `seeded` | Khớp `worker/test/fixtures/seed.sql` (2 danh mục, 2 sản phẩm active, `san-pham-an` đã bị loại như publish) | `ci-assert seeded` |
| `no-products` | 1 danh mục, 0 sản phẩm | Giống `empty`, có một danh mục không có sản phẩm |
| `sparse-category` | 2 danh mục, 1 sản phẩm thuộc `Có hàng` | Chip `Chưa có hàng` không được render (spec #49) |
| `price-spread` | 1 danh mục, 3 sản phẩm: 5.000.000, 12.000.000, 25.000.000 | Chọn lần lượt `3–10 triệu`, `10–20 triệu`, `Từ 20 triệu` (mục 2.7) |
| `edge` | 2 sản phẩm: `het-hang-co-bien-the` (product `out_of_stock`, biến thể `active`), `khong-anh-mo-ta` (không ảnh, không mô tả) | Hết hàng có biến thể active; không ảnh và không mô tả |
| `edge-long` | 1 sản phẩm: slug `ten-dai-khong-khoang-trang` (26 ký tự), tên 66 ký tự không khoảng trắng, mô tả có URL dài | Tràn ngang ở 375px (mục 6.15, 6.16) |

**Lệnh tái lập `edge-long` (đã kiểm trong phiên v1.4):**

```bash
# 1. Chạy stub ở mode edge-long (cổng 8790). Đợi cổng mở.
(cd D:/scratch && STUB_MODE=edge-long node catalog-stub.mjs > D:/scratch/se.log 2>&1 &)
# 2. Kiểm: HTTP 200 và header x-stub-mode phải là edge-long.
curl -s -D - -o /dev/null -H 'x-api-key: stub-key' http://127.0.0.1:8790/api/build/catalog | tr -d '\r' | grep -iE '^HTTP|x-stub-mode'
#    Kết quả đã đo: HTTP/1.1 200 OK / x-stub-mode: edge-long
# 3. Kiểm không có key: phải 401.
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8790/api/build/catalog
#    Kết quả đã đo: 401
```

Mode `edge-long` là mode của stub. **Không** dùng cho `ci-assert.mjs` (chỉ nhận `empty` và `seeded`). Ca này build được và được đo bằng CDP (mục 6.15).



Mode `empty` cũng là trạng thái mà `ci-assert.mjs empty` kiểm. Các mode khác không dùng cho `ci-assert.mjs`.

### 2.6b Script kiểm bổ sung `gate.sh` (ngoài repo, không commit)

Đây là **kiểm bổ sung** cho pha 4, **không thay thế** `integration.sh` (cổng pha 4 theo mục 4). Không cần worker hay CI. Đã chạy trong phiên v1.4: `gate.sh seeded` trên code chưa có pha 4 **FAIL đúng lý do** (`thiếu cờ js`), và kiểm HTML pha 4 **PASS trên bản mô phỏng đầu ra pha 4, FAIL trên baseline**.

Biến môi trường (không có giá trị cố định trong script):
- `REPO_ROOT`: thư mục gốc repo. **Bắt buộc khi script nằm ngoài repo** (mặc định dùng `git rev-parse` từ thư mục của script, sẽ rỗng nếu script không nằm trong repo).
- `SCRATCH_DIR`: nơi ghi log và chứa `catalog-stub.mjs`. Mặc định là thư mục của script.
- `STUB_PORT`: cổng stub, mặc định `8790`.

Lệnh chạy (từ bất kỳ thư mục nào):

```bash
REPO_ROOT=D:/static-shop-cms SCRATCH_DIR=D:/scratch bash D:/scratch/gate.sh seeded
```

Script (đã kiểm `bash -n`, và đã chạy):

```bash
#!/usr/bin/env bash
# Kiểm bổ sung (không thay thế scripts/integration.sh, spec #78).
# Usage: gate.sh <empty|seeded|edge-long|...>
# Biến tùy chọn: REPO_ROOT (mặc định: thư mục git cha của script), SCRATCH_DIR (mặc định: thư mục của script).
set -u
MODE="${1:?usage: gate.sh <mode>}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="${REPO_ROOT:-$(git -C "$SCRIPT_DIR" rev-parse --show-toplevel 2>/dev/null || true)}"
if [ -z "$ROOT" ]; then ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"; fi
D="${SCRATCH_DIR:-$SCRIPT_DIR}"
PORT="${STUB_PORT:-8790}"

stop_stub() {
  for p in $(netstat -ano | grep ":$PORT " | grep LISTENING | awk '{print $5}' | sort -u); do
    taskkill //F //PID "$p" > /dev/null 2>&1 || true
  done
}
stop_stub

(cd "$D" && STUB_MODE="$MODE" node catalog-stub.mjs > "$D/stub-$MODE.log" 2>&1) &
ready=0
for _ in $(seq 1 20); do
  seen=$(curl -s -o /dev/null -D - -H "x-api-key: stub-key" "http://127.0.0.1:$PORT/api/build/catalog" 2>/dev/null | tr -d '\r' | awk -F': ' 'tolower($1)=="x-stub-mode"{print $2}')
  if [ "$seen" = "$MODE" ]; then ready=1; break; fi
  sleep 0.5
done
if [ "$ready" -ne 1 ]; then echo "GATE FAIL: stub không sẵn sàng với mode '$MODE' sau 10s"; stop_stub; exit 1; fi

cd "$ROOT/storefront" && rm -rf dist
WORKER_API_URL="http://127.0.0.1:$PORT" BUILD_API_KEY=stub-key SITE_URL=https://shop.example.test \
  npm run build > "$D/build-$MODE.log" 2>&1
BCODE=$?
stop_stub
if [ "$BCODE" -ne 0 ]; then echo "GATE FAIL: build exit $BCODE (log: $D/build-$MODE.log)"; tail -n 15 "$D/build-$MODE.log"; exit 1; fi

case "$MODE" in
  empty|seeded)
    cd "$ROOT" && node scripts/ci-assert.mjs "$MODE" storefront/dist || { echo "GATE FAIL: ci-assert $MODE"; exit 1; } ;;
esac

# Kiểm HTML của pha 4 (chỉ thứ có ở pha 4). page-product và cta-bar thuộc pha 6, không kiểm ở đây.
cd "$ROOT/storefront/dist" || { echo "GATE FAIL: không có dist"; exit 1; }
grep -q "classList.add('js')" index.html || { echo "GATE FAIL: thiếu cờ js trong <head> của index.html"; exit 1; }
sed -n '/<head>/,/<\/head>/p' index.html | grep -q "classList.add('js')" || { echo "GATE FAIL: cờ js không nằm trong <head>"; exit 1; }
if [ -f san-pham/ao-thun/index.html ]; then
  grep -q 'role="status"' san-pham/ao-thun/index.html || { echo "GATE FAIL: toast thiếu role=status (trang chi tiết)"; exit 1; }
fi
echo "GATE OK (pha 4 kiểm bổ sung): $MODE"
```

### 2.7 Dữ liệu kiểm tay

Dữ liệu seed (`worker/test/fixtures/seed.sql`, đã kiểm dòng 10–11 và 23–25):

| Sản phẩm | Slug | Danh mục | `displayMinPrice` | Bucket giá | Nguồn |
|---|---|---|---|---|---|
| Áo thun cotton | `ao-thun` | Áo (`ao`) | 140.000 (biến thể `Xanh - L` còn hàng) | `lt3` | `seed.sql:10`, biến thể `seed.sql:23–24` |
| Mũ lưỡi trai | `mu-luoi-trai` | Phụ kiện (`phu-kien`) | 90.000 (biến thể `Đen` hết hàng) | `lt3`, `effectiveOutOfStock = true` | `seed.sql:11`, `seed.sql:25`, `ci-assert.mjs:101` |
| Sản phẩm ẩn | `san-pham-an` | (không có) | — | — | `hidden`, không xuất hiện |

Hai sản phẩm seed đều thuộc `lt3`. Không kiểm được `3to10`, `10to20`, `gte20` bằng seed. Dùng mode `price-spread` của stub (mục 2.6):

| Sản phẩm (stub) | Giá | Bucket |
|---|---|---|
| Bàn 5 triệu | 5.000.000 | `3to10` |
| Bàn 12 triệu | 12.000.000 | `10to20` |
| Bàn 25 triệu | 25.000.000 | `gte20` |

Đã kiểm bằng quy tắc `[min, max)` ở mục 4 pha 3: mỗi giá nằm đúng một bucket trong bảng trên.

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
| D2 | Nhãn nav lấy từ tiêu đề đã có trong spec | `Không gian sống` (spec 6.1 mục 4), `Sản phẩm` (plan đặt, spec không có tiêu đề), `brandStory.title` (mặc định `Triết lý thiết kế`, spec 5.1) cho `#cau-chuyen`. Mục chỉ hiện khi có nội dung (spec 5.2). Thứ tự: Không gian sống, Sản phẩm, Triết lý thiết kế | Không tự viết nhãn (spec #53). Mặc định chờ xác nhận (mục 3a) |
| D3 | Trạng thái chip có cả `aria-pressed` lẫn class `.active` | `aria-pressed` là nguồn duy nhất. CSS chọn `.chip[aria-pressed='true']`. Pha 1 giữ thêm `.chip.active` để trang còn hoạt động đến pha 5, pha 5 bỏ `.active` | Một nguồn trạng thái |
| D4 | Giá trị select không khớp kiểu trong `filter.ts` | `#price-select` có value là `PriceBucket` (`all`, `lt3`, `3to10`, `10to20`, `gte20`). `#sort-select` có value là `SortKey` (`default`, `price_asc`, `price_desc`). Thay `newest` ở `index.astro:23` | Không có bảng ánh xạ thứ hai |
| D5 | Spec không ghi nhãn "Đang lọc" và nút xóa | Chip có `data-category-name`, thẻ Không gian sống có `data-space-title`. Nhãn `Đang lọc: {tên}`. Nút `Xóa` có `aria-label="Xóa nhãn lọc"` | Đủ dữ liệu để hiển thị nhãn mà không tra API |
| D6 | Toast cần `role="status"` luôn có trong DOM | Toast có `role="status" aria-live="polite"`, nội dung ban đầu rỗng để không bị đọc khi tải trang. Bỏ `hidden` tại `ShareButton.astro:13` | Spec 6.2, #45, #57 |
| D7 | Spec mâu thuẫn: spec 6.4 đặt hero trong `index.astro`, spec 8.5 chỉ nêu hero ở pha 7 | Chọn: markup và CSS hero (có điều kiện) làm ở pha 5 cùng `index.astro`, theo spec 6.4. Pha 7 chỉ thêm ảnh và cấu hình (`hero.image`, `defaultOgImage`). Spec 8.5 pha 5 được hiểu là gồm hero | Pha 5 có sẵn markup hero để pha 7 chỉ là dữ liệu. Mâu thuẫn ghi ở R15 và R16 |
| D8 | Spec không gán pha cho `#khong-gian`, `#cau-chuyen`, cam kết, tagline | Đặt ở `index.astro` pha 5. Tagline hiển thị ngay dưới H1 trong `#san-pham`. Thứ tự: hero, `#khong-gian`, `#san-pham`, `#cau-chuyen`, cam kết, footer | Spec 6.1 mục 4, 5, 6 |
| D9 | Announcement, footer, `pageClass`, script cờ `js`, `--header-h` | Pha 4, vì cùng sửa `BaseLayout.astro` (spec 6.4) | Sửa một file một lần |
| D10 | Danh mục không có sản phẩm (spec 6.1 mục 5, #68) | Dùng đúng một `#empty-state`, như spec. Khi `products.length === 0`: `#empty-state` không `hidden`, nội dung "Chưa có sản phẩm để hiển thị.", không có nút. Khi có sản phẩm: `#empty-state` `hidden` mặc định, nội dung "Không tìm thấy sản phẩm phù hợp." kèm nút `#reset-filters` "Xóa bộ lọc". Script không chạy khi không có sản phẩm, nên không ghi đè nội dung | Không tạo id thứ hai. Nút chỉ được render khi có sản phẩm |
| D11 | Catalog lỗi phía client (spec #48) | Script ẩn `.filter-bar` và `#khong-gian` bằng thuộc tính `hidden`. Cần `[hidden]` ở pha 1 để có hiệu lực | Spec 6.1 mục 5, #48 |
| D12 | Bo góc: spec nói "mọi control và thẻ" | `--radius` cho chip, nút, ô tìm kiếm, select, thẻ, toast, `.price-box`, `.thumb-btn`, `.share-btn`, `.variant-btn`. Badge (`.badge-discount`, `.badge-oos`, `.price-badge`) giữ 4px | Badge không phải control hay thẻ |
| D13 | Shadow và nền badge hết hàng | Dùng `rgba(41,40,32,...)` trực tiếp, đúng spec 4.3. Không thêm token | Spec #38 không cho token ngoài bảng 4.1 |
| D14 | Spec nói "đường kẻ 2px dưới H2" nhưng không có CSS | `.section-card h2 { display: inline-block; padding-bottom: 6px; border-bottom: 2px solid var(--accent); }` | Đường kẻ bám theo độ rộng chữ |
| D15 | Font serif áp cho đâu | `--font-serif` áp cho `.brand-link`, `.detail-title`, `.section-card h2`, `.hero-title` | Spec 4.4 nói "tiêu đề" và không liệt kê |
| D16 | Thẻ Không gian sống có trường `image` tùy chọn | Trường `image` có trong type nhưng P0 không render, vì không có dữ liệu và không có kích thước khai báo (CLS) | YAGNI |
| D17 | Chiều cao header ở 375px (khi có nav) | **Giữ sticky** theo spec #40. Đo: (A) nav một link (P0): **117px**. (B) nav ba link: **155px**. Không đo được kịch bản "cùng hàng logo" với `.header-inner` hiện tại (nav luôn xuống hàng). Số đo dùng CSS nav thử nghiệm; đo lại ở pha 4 với CSS thật | Đảo #40 là đổi ràng buộc, cần chủ sản phẩm ký spec. **Ngưỡng 130px là đề xuất, chờ chủ sản phẩm quyết** (mục 3a, D17): ai quyết là chủ sản phẩm, quyết trước khi merge `main`, không chặn pha 4 |
| D18 | Thanh CTA dùng font bao nhiêu | Giá trong `.cta-price` là 16px, weight 600, `--primary`. Dòng "Đang xem" 14px, `--muted-text`. Cả hai `nowrap` và ellipsis (spec #76) | Spec không nêu cỡ. Cỡ này làm chiều cao thanh CTA ≤ 120px (#59) |
| D19 | Nút "Xóa bộ lọc" trong empty state | Class `btn-outline` | Nút phụ, không phải CTA chính |
| D20 | Cùng một class cho hai select | Cả `#price-select` và `#sort-select` dùng class `.sort-select` (giữ class hiện có, không đổi tên) | Ít thay đổi nhất |
| D21 | Thẻ Không gian sống là nút hay link | `<button type="button">`, vì bấm đặt bộ lọc và cuộn, không điều hướng | Đúng ngữ nghĩa |
| D22 | og:image của trang chi tiết | `ogImage={product.coverUrl === PLACEHOLDER_IMAGE ? siteConfig.defaultOgImage : product.coverUrl}` (spec 5.4) | Spec #29 |
| D23 | Link trong footer | `tel:` cho hotline. Zalo là link thường, không `target="_blank"` | Spec không nêu, giữ đơn giản |
| D24 | H1 trang chủ | Hero render: H1 nằm trong `.hero`, nội dung là `hero.title`, nếu rỗng là `siteConfig.name`. Hero không render: H1 hiển thị, nội dung `siteConfig.name`, cỡ 28px, đặt đầu `#san-pham` (spec 6.1 mục 3, dòng 346). Luôn đúng một H1 | Khớp spec. Không dùng `sr-only` |
| D25 | Catalog lỗi (spec #48) | Khi `/catalog.json` lỗi, script ẩn `.filter-bar`, `#khong-gian` và `.header-search`. `.header-search` là phần mở rộng so với spec #48 (ô tìm kiếm không làm gì nếu không có catalog). Wording #48 trong spec cần sửa khi chủ sản phẩm xác nhận (R16) | Không có điều khiển chết (cùng nguyên tắc #65) |
| D27 | Thanh CTA đặt trong cột thông tin | Đặt ngay sau khối chọn biến thể, trước `ShareButton`. Từ 768px là `position: static` trong cột (spec 6.2, dòng 484). Dưới 768px là `position: fixed`. `.detail-card` không có `transform`, `filter` hay `contain` (`global.css:255–263`), nên `fixed` vẫn bám viewport | Khớp spec 6.2. Lý do v1.0 ("grid làm mất fixed") là sai và đã bỏ |
| D28 | Script không có `return` cấp module | `<script>` của Astro là module. `return` cấp module là lỗi TS1108 (đã kiểm bằng tsc strict, `D:/scratch/tscheck/a_toplevel_return.ts`). Logic của trang chủ nằm trong `init()`, gọi `init()` một lần, các điều kiện dùng `if` lồng. Spec 6.1 mục 5 và spec dòng 383 có `return` cấp module, plan không copy nguyên văn | Tránh lỗi cú pháp (điểm 1 của điều phối) |
| D29 | Tagline | Render có điều kiện: `siteConfig.tagline` có giá trị thì hiện ngay dưới H1 trong `#san-pham`, ẩn khi rỗng (spec 5.2). P0 để trống nên không hiện | Thiếu trong v1.0, đã thêm ở bước 5.5 |
| D30 | Cổng pha 4 là `scripts/integration.sh`, không phải `gate.sh` | Spec #78 và 8.5 mục 4 yêu cầu `integration.sh` (hai build `empty` và `seeded` qua `ci-assert`). v1.2 hạ nó thành "tùy chọn" và đặt `gate.sh` làm cổng chính: mâu thuẫn với spec, đã sửa ở v1.3 và giữ ở v1.4 | `gate.sh` không đi qua `wrangler`, D1, và restore drill, nên không thay thế được #78. Định nghĩa duy nhất ở mục 4, cổng pha 4. Trạng thái "chưa đạt #78" đến khi có exit 0 thật |
| D26 | Selector `*`, `body`, `[id]` trong spec 4.2 mục 3 và 6.0 | Plan chỉ áp `[id] { scroll-margin-top }` (không `*` và không `body`). Spec 4.2 mục 3 và 6.0 mâu thuẫn về cách viết, kế hoạch chọn bản rút gọn. **Đề xuất sửa spec** (đưa vào đợt duyệt, mục 3a) | Chỉ đổi selector, không đổi hành vi (`scroll-margin-top` cho đích neo `[id]`) |

### 3a. Quyết định mặc định đang chờ chủ sản phẩm xác nhận

Các mục dưới đây được thực thi theo mặc định trong plan. Không chặn pha 1 đến 6. Chủ sản phẩm có thể đổi trước khi merge.

| # | Mặc định trong plan | Lý do | Nếu chủ sản phẩm đổi |
|---|---|---|---|
| D2 | Nhãn nav: `Không gian sống`, `Sản phẩm`, `Triết lý thiết kế` (lấy từ `brandStory.title`) | Lấy từ tiêu đề đã có trong spec, không tự viết | Đổi `navLinks` trong `index.astro` (bước 5.4) |
| D17 | Header **sticky** trên mobile, giữ theo spec #40 | Spec #40 đã loại phương án không sticky dưới 768px. Đảo #40 là đổi ràng buộc (spec 8.1). Hai kịch bản đo được: 117px (một link) và 155px (ba link), xem mục 3 | Nếu chủ sản phẩm muốn không sticky: sửa spec #40 trước, rồi sửa `.site-header` và `--header-h` trong `global.css`. Plan không tự đảo |
| D31 | Ngưỡng `.cta-bar` ≤ 120px (spec #59) | Plan **không tự quyết**. Hai phương án cho chủ sản phẩm: (1) **giữ 120px kể cả khi có safe-area**: đo 95px không safe-area, 129px với safe-area giả lập 34px, nên phải giảm nội dung hoặc cỡ chữ của thanh CTA; (2) **sửa #59 trước pha 6** để nới ngưỡng có lý do (cập nhật spec). **Chờ D31 trước khi bắt đầu pha 6**: không ai bắt đầu pha 6 khi ngưỡng chưa có | Spec #59 không có ngoại lệ theo safe-area. Đóng pha 6 khi safe-area = 0 mà iPhone chưa đo là kiểu "pass DevTools, fail thiết bị thật" | Chủ sản phẩm chọn một phương án. Plan ghi phương án được chọn và cập nhật tiêu chí 6.14 và mục 6 |
| D32 | Pha 5 làm trên nhánh khi #78 chưa đạt | Chấp nhận có điều kiện: pha 5 được làm trên nhánh `feat/wood-furniture-redesign` khi `integration.sh` chưa xanh, với điều kiện **không merge `main` trước khi #78 đạt** (kiểm lại bằng `integration.sh` hoặc CI `integration`). Lựa chọn quy trình, không phải quyết định kỹ thuật | Chờ điều phối xác nhận. Nếu không chấp nhận, pha 5 chờ #78 đạt |
| D24 | H1 hiện 28px khi không có hero | Khớp spec 6.1 mục 3 (dòng 346) | Đổi cỡ `.page-title` (bước 5.2) |
| D25 | Ẩn `.header-search` khi catalog lỗi | Điều khiển chết nếu không ẩn. Đây là phần mở rộng so với spec #48 | Bỏ dòng ẩn `.header-search` trong `catch` (bước 5.6) và giữ spec #48 nguyên |
| D26 | Selector trong spec 4.2 mục 3 và 6.0 không khớp (`*`, `body`, `[id]`) | Plan chỉ dùng `[id] { scroll-margin-top: var(--header-h) }` (không `*`, không `body`). Đề xuất sửa spec 4.2 cho khớp 6.0 | Sửa spec 4.2 khi duyệt, không đổi hành vi (đích neo là phần tử có `id`) |
| #42 vs #65 (spec) | Mâu thuẫn trong spec: #42 đặt `<details open>` để không có JS vẫn thấy bộ lọc; #65 và spec 6.1 mục 5 ẩn `.filter-bar` khi không có JS (`html:not(.js) .filter-bar`), kéo theo `<details>` bị ẩn. Không thể đồng thời đúng | Plan theo **#65** (bước 4.11b): `.filter-bar` ẩn khi không có JS, không có điều khiển chết. `open` vẫn có trong HTML nhưng không có tác dụng khi `.filter-bar` ẩn | Đưa sửa **#42** vào đợt duyệt spec: hoặc bỏ "vẫn thấy bộ lọc" khỏi #42, hoặc đổi #65. Plan không tự sửa spec |
| #73 (spec) | Giữ `mode: 'space'` và thẻ Không gian sống trong P0 | Mặc định v1.5 của spec | Hoãn sang P1: bỏ `livingSpaces` khỏi pha 5, giữ `filter.test.ts` |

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

**Bước 2.1.** Thay toàn bộ file bằng khối code ở spec mục 5.1 (từ `export interface LivingSpaceConfig` đến hết `siteConfig`, spec dòng 200–276). Copy nguyên văn, không sửa giá trị. Giá trị đã đúng với thông tin kinh doanh (spec mục 1): `name: 'Xưởng Gỗ Sơn Hải'`, `hotlineDisplay: '0386 407 120'`, `hotlineTel: '+84386407120'`, `zaloUrl: 'https://zalo.me/0386407120'`. Các trường marketing để trống (`tagline`, `hero.title`, `hero.subtitle`, `hero.eyebrow`, `hero.ctaLabel`, `brandStory.body`, `announcement`, `address`, `hours`). `hero.image` để `''` (P0).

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

**Khung `storefront/src/lib/filter.test.ts` (bước 3.1 tạo file đúng khung này, rồi thêm một `it()` cho mỗi dòng của bảng ca bên dưới, đặt trong đúng `describe`). Khung này đã kiểm bằng `tsc --strict` với stub của `vitest` và `filter.ts`:**

```ts
import { describe, expect, it } from 'vitest';
import { filterAndSort, normalizeVi, priceInBucket, type FilterItem, type FilterState } from './filter';

function item(overrides: Partial<FilterItem> & { id: string; name: string }): FilterItem {
  return {
    category_id: null,
    displayMinPrice: 0,
    sort_order: 0,
    updated_at: '2026-12-19T00:00:00.000Z',
    ...overrides,
  };
}

const ALL: FilterState = { query: '', filter: { mode: 'all' }, price: 'all', sort: 'default' };

describe('normalizeVi', () => {
  it('bỏ dấu và đổi Đ hoa thành d', () => {
    expect(normalizeVi('Đèn bàn')).toBe('den ban');
  });
});

describe('priceInBucket', () => {
  it('nửa mở [min, max): 10 triệu thuộc 10–20, không thuộc 3–10', () => {
    expect(priceInBucket(10_000_000, '10to20')).toBe(true);
    expect(priceInBucket(10_000_000, '3to10')).toBe(false);
  });
});

describe('filterAndSort', () => {
  it('query zzzzz trả rỗng', () => {
    const items = [item({ id: 'a', name: 'Bàn ăn' })];
    expect(filterAndSort(items, { ...ALL, query: 'zzzzz' })).toEqual([]);
  });
});
```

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

**Bước 4.11b (global.css, cờ `js`, spec 6.1 mục 5 và #65).** Thêm rule sau. Khi không có JS, chip và select không hiện, nên không có điều khiển chết. Lưới SSR vẫn đầy đủ.

```css
html:not(.js) .filter-bar {
  display: none;
}
```

Rule này phụ thuộc `.filter-bar` (định nghĩa ở pha 1) và class `js` do bước 4.2 thêm. Đặt ở pha 4 để cờ `js` và rule đi cùng nhau.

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

**Cổng pha 4 (định nghĩa duy nhất, theo spec #78 và 8.5 mục 4).**

- **Cổng pha 4 = `scripts/integration.sh`**, chạy local trên Git Bash, hoặc job CI `integration` (`.github/workflows/ci.yml:54–72`). Đạt khi exit 0. Ghi lệnh, exit code, và đường dẫn log (`wrangler-integration.log` khi lỗi; `scripts/integration.sh:47–52`).
- **Trạng thái cho đến khi có kết quả thật: "chưa đạt #78".** Đây là trạng thái bắt buộc của pha 4. Không được ghi pha 4 là đạt khi chưa có exit 0 từ `integration.sh` (local hoặc CI).
- **Pha 6 không yêu cầu `integration.sh` mới.** Cổng pha 6 dùng gate local (mục 2.6b) và kiểm trình duyệt (mục 6). Nếu `integration.sh` chưa đạt, pha 6 vẫn có thể hoàn tất trên nhánh, nhưng không merge `main` khi #78 chưa đạt.
- **`gate.sh` (mục 2.6b) chỉ là kiểm bổ sung**, không thay thế `integration.sh`. Nó không đi qua worker, D1, hay restore drill.
- Kiểm bổ sung pha 4 của `gate.sh`: `ci-assert` cho `empty` và `seeded`, cờ `js` nằm trong `<head>` của `index.html`, `role="status"` của toast trên `san-pham/ao-thun/index.html`. **Không** kiểm `page-product` và `.cta-bar`, vì hai thứ đó thuộc pha 6.

---

### Pha 5: `index.astro` (trang chủ, lọc, hero có điều kiện)

**File:**
- `storefront/src/pages/index.astro` (thay toàn bộ)
- `storefront/src/styles/global.css` (rule bộ lọc, lưới, hero, nút, tagline)

Nguồn đối chiếu: `index.astro` hiện 134 dòng. Thanh lọc ở dòng 10–27, script ở dòng 39–133. Logic lọc chuyển sang `lib/filter.ts` (spec 6.1 mục 5, #41). Markup hero nằm ở pha này (D7).

**Bước 5.1 (CSS, chip, bộ lọc, lưới).** Thêm hoặc thay:
- `.chips` (dòng gốc `global.css:104–108`): `flex-wrap: nowrap; overflow-x: auto; padding: 4px;` (spec #25). Bỏ `flex-wrap: wrap`.
- `.chip`: thêm `flex: 0 0 auto; white-space: nowrap;`.
- `.chip[aria-pressed='true']`: `background: var(--primary); border-color: var(--primary); color: var(--on-primary);`. Class `.chip.active` (pha 1) bị xóa ở bước 5.7.
- `.filter-details > summary`: `display: flex; align-items: center; cursor: pointer; font-size: 14px;`.
- `.sort-select` (dùng cho `#price-select` và `#sort-select`, D20): giữ như pha 1.
- `.filter-label`: `display: flex; gap: 8px; align-items: center; font-size: 14px; color: var(--muted-text);`.
- `.filter-label button`: `min-height: 44px; min-width: 44px; background: none; border: 1px solid var(--muted); border-radius: var(--radius); cursor: pointer;`.
- Dưới 768px, các điều khiển sau có `min-height: 44px` (spec #71: chip, nút biến thể, CTA, `summary` và `select` của bộ lọc):
  ```css
  @media (max-width: 767px) {
    .chip,
    .sort-select,
    .filter-details > summary {
      min-height: 44px;
    }
  }
  ```
  `.variant-btn` được xử lý ở bước 6.10b.
- Từ 768px, `<details>` của bộ lọc không tạo hộp riêng và `summary` ẩn (spec 6.1 mục 5):
  ```css
  @media (min-width: 768px) {
    .filter-details {
      display: contents;
    }
    .filter-details > summary {
      display: none;
    }
  }
  ```
- Lưới. Hiện trạng (HEAD, `global.css:136–153`): base `repeat(2, minmax(0, 1fr))`, `@media (min-width: 768px)` `repeat(4, …)`, `@media (min-width: 1024px)` `repeat(5, …)`, tức gốc là **2 → 4 → 5**. Đích theo spec #26 là **2 → 3 → 4**. Base giữ `repeat(2, minmax(0, 1fr))`, `gap: 10px`. `@media (min-width: 768px)` đổi thành `repeat(3, minmax(0, 1fr))`, `gap: 14px`. `@media (min-width: 1024px)` đổi thành `repeat(4, minmax(0, 1fr))`. Khớp spec #26.

**Bước 5.2 (CSS, hero, tiêu đề, nút).** Thêm vào `global.css`. Thứ tự trong `.btn-*` là bắt buộc: `font: inherit;` đứng trước `font-weight: 600;`. Mẫu đúng là `.share-btn` (`global.css:394–395`).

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
  .hero {
    aspect-ratio: 16 / 9;
  }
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

.hero-content {
  position: relative;
  max-width: 720px;
  padding: var(--space-4) max(16px, env(safe-area-inset-right)) var(--space-4) max(16px, env(safe-area-inset-left));
  color: var(--on-primary);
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

.hero-title,
.page-title {
  font-family: var(--font-serif);
  font-size: 28px;
  line-height: 1.25;
  margin: 0 0 var(--space-2);
}

@media (min-width: 768px) {
  .hero-title {
    font-size: 40px;
  }
}

.hero-subtitle {
  margin: 0 0 var(--space-4);
}

.tagline {
  margin: 0 0 var(--space-4);
  color: var(--muted-text);
}

.btn-primary,
.btn-primary--inverse,
.btn-outline {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 10px 16px;
  font: inherit;
  font-weight: 600;
  text-decoration: none;
  border-radius: var(--radius);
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

Ghi chú: `.hero--plain` không có `<img>` và không có lớp phủ. Nền lấy từ `.hero` (`--secondary`). Nút trên hero dùng `class="btn-primary--inverse"` một mình, vì selector nhóm đã gồm các thuộc tính chung.

**Bước 5.3 (CSS, thẻ Không gian sống).**

```css
.space-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
  margin-bottom: var(--space-5);
}

@media (min-width: 768px) {
  .space-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.space-card {
  text-align: left;
  min-height: 44px;
  padding: var(--space-4);
  font: inherit;
  color: var(--text);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  cursor: pointer;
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

**Bước 5.4 (index.astro, frontmatter).** Thay toàn bộ frontmatter (dòng 1–7 cũ). Mapping `categorySlugs` dùng `flatMap` và kiểm id trước khi dùng. Không có `Map.get` không kiểm (đã kiểm `tsc --strict`: `Map.get` trả `undefined` gây TS2532 và TS2345 nếu không kiểm, `tsconfig` của repo là `astro/tsconfigs/strict`).

```astro
---
import BaseLayout from '../layouts/BaseLayout.astro';
import ProductCard from '../components/ProductCard.astro';
import { getCatalog } from '../lib/catalog';
import { siteConfig } from '../site.config';

const catalog = await getCatalog();
const hasProducts = catalog.products.length > 0;

const slugToId = new Map(catalog.categories.map((c) => [c.slug, c.id] as const));
const countById = new Map<string, number>();
for (const p of catalog.products) {
  if (p.category_id) countById.set(p.category_id, (countById.get(p.category_id) ?? 0) + 1);
}

// Spec 5.3: slug không tồn tại bị bỏ kèm console.warn lúc build. Thẻ rỗng bị ẩn.
const spaces = siteConfig.livingSpaces
  .map((space) => ({
    id: space.id,
    title: space.title,
    subtitle: space.subtitle,
    categoryIds: space.categorySlugs.flatMap((slug) => {
      const id = slugToId.get(slug);
      if (id === undefined) {
        console.warn(`[livingSpaces] slug không tồn tại: ${slug}`);
        return [];
      }
      return (countById.get(id) ?? 0) > 0 ? [id] : [];
    }),
  }))
  .filter((s) => s.categoryIds.length > 0);

// Spec #49: chỉ hiện danh mục có ít nhất một sản phẩm.
const visibleCategories = catalog.categories.filter((c) => (countById.get(c.id) ?? 0) > 0);

const hasHero = Boolean(siteConfig.hero.title || siteConfig.hero.image);
const heroImage = siteConfig.hero.image;
// Spec #56: H1 là hero.title, nếu rỗng là siteConfig.name. Luôn đúng một H1.
const heroTitle = siteConfig.hero.title || siteConfig.name;

// D2: nav chỉ hiện mục có nội dung (spec 5.2).
const navLinks = [
  ...(spaces.length > 0 ? [{ href: '#khong-gian', label: 'Không gian sống' }] : []),
  { href: '#san-pham', label: 'Sản phẩm' },
  ...(siteConfig.brandStory.body ? [{ href: '#cau-chuyen', label: siteConfig.brandStory.title }] : []),
];
---
```

**Bước 5.5 (index.astro, markup).** Thay toàn bộ phần body (dòng 9–37 cũ). Thứ tự, từ trên xuống:

1. `<BaseLayout showSearch={true} canonicalPath="/" navLinks={navLinks}>`.
2. Hero, khi `hasHero`. Nếu có `heroImage`, render `<img>` tuyệt đối với `fetchpriority="high"`, không có `loading`, và lớp phủ `aria-hidden`. Nếu không có `heroImage`, class `hero--plain`. Nội dung: eyebrow, `<h1 id="hero-title" class="hero-title">`, subtitle, nút CTA, mỗi phần chỉ render khi có giá trị.
3. `#khong-gian`, khi `spaces.length > 0`: `<h2>Không gian sống</h2>` và các `<button class="space-card">`.
4. `<section id="san-pham">`:
   - Khi `!hasHero`: `<h1 id="hero-title" class="page-title">` với `heroTitle` (D24).
   - Tagline, khi `siteConfig.tagline` có giá trị (D29).
   - Thanh lọc `.filter-bar` chỉ render khi `hasProducts`. Trong đó `<details class="filter-details" id="filter-details" open>`: có thuộc tính `open` để không có JS vẫn thấy bộ lọc trên desktop. Script đồng bộ `open` theo màn hình (bước 5.6, spec #27, #42).
   - `.product-grid`: `data-has-products` và `hidden={!hasProducts}` (D10).
   - `#empty-state`: `hidden={hasProducts}`. Khi có sản phẩm, nội dung "Không tìm thấy sản phẩm phù hợp." và nút `#reset-filters`. Khi không có sản phẩm, "Chưa có sản phẩm để hiển thị.", không có nút (D10).
5. `#cau-chuyen`, khi `siteConfig.brandStory.body` có giá trị.
6. "Cam kết dịch vụ", khi `siteConfig.commitments.length > 0`.

```astro
<BaseLayout showSearch={true} canonicalPath="/" navLinks={navLinks}>
  {hasHero && (
    <section class={`hero${heroImage ? '' : ' hero--plain'}`} aria-labelledby="hero-title">
      {heroImage && (
        <>
          <img class="hero-img" src={heroImage} alt={siteConfig.hero.imageAlt} width="1280" height="720" fetchpriority="high" decoding="async" />
          <div class="hero-overlay" aria-hidden="true"></div>
        </>
      )}
      <div class="hero-content">
        {siteConfig.hero.eyebrow && <p class="hero-eyebrow">{siteConfig.hero.eyebrow}</p>}
        <h1 id="hero-title" class="hero-title">{heroTitle}</h1>
        {siteConfig.hero.subtitle && <p class="hero-subtitle">{siteConfig.hero.subtitle}</p>}
        {siteConfig.hero.ctaLabel && (
          <a class="btn-primary--inverse" href="#san-pham">{siteConfig.hero.ctaLabel}</a>
        )}
      </div>
    </section>
  )}

  {spaces.length > 0 && (
    <section id="khong-gian" class="section-card" aria-labelledby="khong-gian-title">
      <h2 id="khong-gian-title">Không gian sống</h2>
      <div class="space-grid">
        {spaces.map((s) => (
          <button type="button" class="space-card" data-space-id={s.id} data-space-title={s.title} data-category-ids={s.categoryIds.join(' ')}>
            <h3>{s.title}</h3>
            <p>{s.subtitle}</p>
          </button>
        ))}
      </div>
    </section>
  )}

  <section id="san-pham" aria-label="Sản phẩm">
    {!hasHero && <h1 id="hero-title" class="page-title">{heroTitle}</h1>}
    {siteConfig.tagline && <p class="tagline">{siteConfig.tagline}</p>}

    {hasProducts && (
      <div class="filter-bar" id="filter-bar">
        <div class="chips" id="category-chips" role="group" aria-label="Danh mục">
          <button type="button" class="chip" data-category="" aria-pressed="true">Tất cả</button>
          {visibleCategories.map((c) => (
            <button type="button" class="chip" data-category={c.id} data-category-name={c.name} aria-pressed="false">{c.name}</button>
          ))}
        </div>
        <details class="filter-details" id="filter-details" open>
          <summary>Lọc và sắp xếp <span id="filter-count"></span></summary>
          <select id="price-select" class="sort-select" aria-label="Lọc theo giá">
            <option value="all">Tất cả</option>
            <option value="lt3">Dưới 3 triệu</option>
            <option value="3to10">3–10 triệu</option>
            <option value="10to20">10–20 triệu</option>
            <option value="gte20">Từ 20 triệu</option>
          </select>
          <select id="sort-select" class="sort-select" aria-label="Sắp xếp sản phẩm">
            <option value="default">Mặc định</option>
            <option value="price_asc">Giá thấp → cao</option>
            <option value="price_desc">Giá cao → thấp</option>
          </select>
        </details>
        <div class="filter-label" id="filter-label" hidden>
          <span id="filter-label-text"></span>
          <button type="button" id="filter-label-clear" aria-label="Xóa nhãn lọc">×</button>
        </div>
      </div>
    )}

    <div class="product-grid" id="product-grid" data-has-products={hasProducts ? 'true' : 'false'} hidden={!hasProducts}>
      {catalog.products.map((product) => (
        <ProductCard product={product} />
      ))}
    </div>

    <div class="empty-state" id="empty-state" hidden={hasProducts}>
      {hasProducts ? (
        <>
          Không tìm thấy sản phẩm phù hợp.
          <button type="button" class="btn-outline" id="reset-filters">Xóa bộ lọc</button>
        </>
      ) : (
        'Chưa có sản phẩm để hiển thị.'
      )}
    </div>
  </section>

  {siteConfig.brandStory.body && (
    <section id="cau-chuyen" class="section-card" aria-labelledby="cau-chuyen-title">
      <h2 id="cau-chuyen-title">{siteConfig.brandStory.title}</h2>
      <p class="description-text">{siteConfig.brandStory.body}</p>
    </section>
  )}

  {siteConfig.commitments.length > 0 && (
    <section class="section-card" aria-labelledby="cam-ket-title">
      <h2 id="cam-ket-title">Cam kết dịch vụ</h2>
      <ul>
        {siteConfig.commitments.map((c) => (
          <li><strong>{c.title}</strong> {c.description}</li>
        ))}
      </ul>
    </section>
  )}
</BaseLayout>
```

**Bước 5.6 (index.astro, script).** Thay toàn bộ `<script>` (dòng 39–133 cũ) bằng khối dưới đây. Khối này đã được kiểm `tsc --strict` cùng một stub của `filter.ts` có chữ ký đúng mục 4 pha 3 (`D:/scratch/tscheck/script.ts`), không có `return` cấp module, và mọi `Map.get` đều được kiểm. Logic gom trong `init()`, gọi đúng một lần. Import đường dẫn `../lib/filter` vì file nằm ở `src/pages/`.

```ts
import { filterAndSort, type ActiveFilter, type FilterItem, type PriceBucket, type SortKey } from '../lib/filter';
function init(): void {
  const grid = document.getElementById('product-grid');
  const emptyState = document.getElementById('empty-state');
  const filterBar = document.getElementById('filter-bar');
  const spacesSection = document.getElementById('khong-gian');
  const searchInput = document.getElementById('search-input') as HTMLInputElement | null;
  const priceSelect = document.getElementById('price-select') as HTMLSelectElement | null;
  const sortSelect = document.getElementById('sort-select') as HTMLSelectElement | null;
  const chipButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('#category-chips .chip'));
  const spaceButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.space-card'));
  const filterDetails = document.getElementById('filter-details') as HTMLDetailsElement | null;
  const filterCount = document.getElementById('filter-count');
  const filterLabel = document.getElementById('filter-label');
  const filterLabelText = document.getElementById('filter-label-text');
  const filterLabelClear = document.getElementById('filter-label-clear');
  const resetBtn = document.getElementById('reset-filters');
  const hasProducts = grid?.dataset.hasProducts === 'true';

  if (grid && emptyState && hasProducts) {
    let filter: ActiveFilter = { mode: 'all' };
    let filterName = '';
    let price: PriceBucket = 'all';
    let sort: SortKey = 'default';
    let items: FilterItem[] = [];
    let catalogLoaded = false;
    const cardMap = new Map<string, HTMLElement>();
    grid.querySelectorAll<HTMLElement>('[data-product-card]').forEach((el) => {
      if (el.dataset.id) cardMap.set(el.dataset.id, el);
    });

    const applyFilters = (): void => {
      if (catalogLoaded) {
        const result = filterAndSort(items, {
          query: searchInput?.value ?? '',
          filter,
          price,
          sort,
        });
        const visibleIds = new Set(result.map((i) => i.id));
        cardMap.forEach((el, id) => {
          el.hidden = !visibleIds.has(id);
        });
        result.forEach((item) => {
          const el = cardMap.get(item.id);
          if (el) grid.appendChild(el);
        });
        emptyState.hidden = result.length > 0;
      }
    };

    const syncUi = (): void => {
      chipButtons.forEach((b) => {
        const on =
          filter.mode === 'category'
            ? b.dataset.category === filter.categoryId
            : filter.mode === 'all' && b.dataset.category === '';
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if (filterLabel && filterLabelText) {
        filterLabel.hidden = filter.mode === 'all';
        filterLabelText.textContent = `Đang lọc: ${filterName}`;
      }
      const n = (filter.mode !== 'all' ? 1 : 0) + (price !== 'all' ? 1 : 0) + (sort !== 'default' ? 1 : 0);
      if (filterCount) filterCount.textContent = n > 0 ? `(${n})` : '';
    };

    const setFilter = (next: ActiveFilter, name: string): void => {
      filter = next;
      filterName = name;
      syncUi();
      applyFilters();
    };

    const resetAll = (): void => {
      price = 'all';
      sort = 'default';
      if (priceSelect) priceSelect.value = 'all';
      if (sortSelect) sortSelect.value = 'default';
      if (searchInput) searchInput.value = '';
      setFilter({ mode: 'all' }, '');
    };

    chipButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.category ?? '';
        if (id === '') {
          setFilter({ mode: 'all' }, '');
        } else {
          setFilter({ mode: 'category', categoryId: id }, btn.dataset.categoryName ?? '');
        }
      });
    });

    spaceButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const categoryIds = (btn.dataset.categoryIds ?? '').split(' ').filter((s) => s !== '');
        setFilter({ mode: 'space', spaceId: btn.dataset.spaceId ?? '', categoryIds }, btn.dataset.spaceTitle ?? '');
        document.getElementById('san-pham')?.scrollIntoView({ block: 'start' });
      });
    });

    if (filterLabelClear) {
      filterLabelClear.addEventListener('click', () => setFilter({ mode: 'all' }, ''));
    }
    if (resetBtn) {
      resetBtn.addEventListener('click', resetAll);
    }
    if (priceSelect) {
      priceSelect.addEventListener('change', () => {
        price = priceSelect.value as PriceBucket;
        syncUi();
        applyFilters();
      });
    }
    if (sortSelect) {
      sortSelect.addEventListener('change', () => {
        sort = sortSelect.value as SortKey;
        syncUi();
        applyFilters();
      });
    }
    if (searchInput) {
      searchInput.addEventListener('input', applyFilters);
    }

    if (filterDetails) {
      const details = filterDetails;
      const mq = window.matchMedia('(min-width: 768px)');
      const syncOpen = (): void => {
        details.open = mq.matches;
      };
      syncOpen();
      mq.addEventListener('change', syncOpen);
    }

    syncUi();

    fetch('/catalog.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: { products?: unknown }) => {
        items = Array.isArray(data.products) ? (data.products as FilterItem[]) : [];
        catalogLoaded = true;
        applyFilters();
      })
      .catch(() => {
        filterBar?.setAttribute('hidden', '');
        spacesSection?.setAttribute('hidden', '');
        document.querySelector('.header-search')?.setAttribute('hidden', '');
      });
  }
}

init();
```

Ghi chú đối chiếu:
- `setFilter` là điểm duy nhất đổi `filter`, nên nhãn "Đang lọc" và `aria-pressed` luôn đồng bộ (spec 6.1 mục 5).
- `#filter-count` đếm đúng ba nguồn: chế độ, giá, sắp xếp.
- Nhánh `catch` ẩn `.filter-bar`, `#khong-gian` và `.header-search` (D25). Lưới SSR được giữ.
- Dòng `filterAndSort(...)` nhận `query` thô. Hàm trim và normalize bên trong (spec #62).

**Bước 5.7 (bỏ `.active`).** Trong markup, chip "Tất cả" không có class `active`. Xóa rule `.chip.active` ở `global.css` (pha 1). Trạng thái chỉ đi qua `aria-pressed` (D3).

**Bước 5.8 (kiểm hero không lọt vào pha này).** Pha 5 không đưa ảnh vào. Chuỗi `hero-living-room` không được xuất hiện trong `storefront/src` ở cuối pha 5 (ảnh và cấu hình là pha 7).

**Bước 5.9 (kiểm chứng tĩnh).**

```bash
cd D:/static-shop-cms
grep -n "aria-pressed" storefront/src/pages/index.astro
grep -n "from '../lib/filter'" storefront/src/pages/index.astro
grep -n "newest" storefront/src/pages/index.astro && echo "FAIL" || echo "OK no newest"
grep -n "chip active\|\.chip\.active" storefront/src/pages/index.astro storefront/src/styles/global.css && echo "FAIL" || echo "OK no active class"
grep -rn "hero-living-room" storefront/src && echo "FAIL" || echo "OK no hero image yet"
```

Sau `npm run check`, mọi lỗi TS1108 (return cấp module) và TS2532 (`Map.get` không kiểm) phải không có. Kết quả `npm run check` đã là gate.

Sau khi build `dist` (stub mục 2.6, hoặc `integration.sh`), kiểm `storefront/dist/index.html`:
- `grep -c "<h1" storefront/dist/index.html` bằng `1` (spec #56).
- `grep -o 'id="sort-select"' storefront/dist/index.html | wc -l` và `grep -o 'id="price-select"' ... | wc -l` đều bằng `1`.
- `grep -o '<details[^>]*>' storefront/dist/index.html` có `open`.

**Tiêu chí chấp nhận pha 5:**
- Cổng chung pass, gồm `npm test` có `filter.test.ts`.
- Bước 5.9 pass.
- Kiểm tay trên `astro preview`, với dữ liệu seeded (mục 2.5):
  - Gõ `ban an` không dấu: khớp đúng sản phẩm có tên chứa `bàn ăn`. Gõ `zzzzz`: `#empty-state` hiện và không có `.product-card` nào hiển thị. Kiểm bằng `document.querySelectorAll('.product-card:not([hidden])').length === 0`.
  - Nút "Xóa bộ lọc" đưa `filter`, giá, sắp xếp và ô tìm kiếm về mặc định.
  - Chip đúng `aria-pressed`. Nhãn "Đang lọc" đúng. Summary `(N)` đúng.
- Kiểm tay với mode `price-spread` (mục 2.6): `3–10 triệu` chỉ hiện `Bàn 5 triệu`; `10–20 triệu` chỉ hiện `Bàn 12 triệu`; `Từ 20 triệu` chỉ hiện `Bàn 25 triệu`.
- Mode `no-products`: `#empty-state` hiện "Chưa có sản phẩm để hiển thị.", không có `#reset-filters`, không có `.filter-bar`, không có `#product-grid` hiển thị.
- Mode `sparse-category`: không có chip `Chưa có hàng`.
- Catalog lỗi (chặn `/catalog.json` trong DevTools, tải lại, seeded): `#filter-bar`, `#khong-gian`, `.header-search` ẩn. Lưới SSR đủ sản phẩm.
- Desktop, 1024×768: `#filter-details` đang `open`, `summary` ẩn, chip và hai select cùng một hàng. Kiểm trên Chrome và Safari (R2).
- Mobile, 375px: `#filter-details` không `open` sau khi tải. Đổi sang 1024px thì `open` thành `true`, và đổi ngược thì `false` (sync `matchMedia`).
- Không tràn ngang: `document.documentElement.scrollWidth <= document.documentElement.clientWidth` là `true` ở 375px và 414px, trên trang chủ seeded và trên trạng thái `no-products`.

**Cổng pha 5:** cổng chung, cộng các tiêu chí kiểm tay ở trên. Ghi kết quả từng mục vào báo cáo.

---

### Pha 6: trang chi tiết, 404, placeholder và favicon

**File:**
- `storefront/src/pages/san-pham/[slug].astro`
- `storefront/src/pages/404.astro`
- `storefront/public/placeholder-product.svg`
- `storefront/public/favicon.svg`
- `storefront/src/styles/global.css` (rule thanh CTA, body.page-product)

Nguồn đối chiếu: `[slug].astro` hiện 235 dòng (`wc -l`, đã đo v1.3). Frontmatter dòng 1–36. Markup gallery dòng 57–89. Khối giá và nút dòng 92–112. Biến thể dòng 114–137. Script dòng 166–234.

**Bước 6.1 (frontmatter).**
- Thêm `import { siteConfig } from '../../site.config';` (sau dòng 4).
- Đổi `initialOutOfStock` (dòng 26–27) thành `isOos` với cùng biểu thức. Cập nhật mọi chỗ dùng: dòng 29 (`initialDiscount`) và dòng 109 (`hidden={!isOos}`). Dòng 35 là `metaDescription`, không liên quan.
- Thêm `const ogImage = product.coverUrl === PLACEHOLDER_IMAGE ? siteConfig.defaultOgImage : product.coverUrl;` (spec 5.4, D22).
- Thêm `const hasCta = Boolean(siteConfig.contact.hotlineTel || siteConfig.contact.zaloUrl);` (spec 6.2, #23).
- Thêm `const hasVariants = product.variants.length > 0;`.

**Bước 6.1b (truyền `pageClass`, thiếu trong v1.1).** Đo lại trong phiên v1.2 (và cần đo lại ở pha 6, đây là điều kiện chấp nhận). Đã kiểm: `[slug].astro:38–44` là `<BaseLayout` không có prop `pageClass` (đọc file thật: `title`, `description`, `ogImage`, `ogType`, `canonicalPath`). Đo baseline trên `seeded`: `body` không có class và header `sticky` ở 375px (`/san-pham/ao-thun/`). Đo sau khi thêm class (bản sao có CSS `body.page-product .site-header { position: static }`): header `static`, cao 52px.

Thêm `pageClass="page-product"` vào `<BaseLayout` (sau `canonicalPath`, dòng 43). Kết quả: `<body class="page-product">`, và theo spec 6.0 `body.page-product .site-header { position: static; }` áp dụng. Hệ quả nếu thiếu: header sticky trên trang chi tiết (vi phạm spec #8 và #67), và `body.page-product { padding-bottom: var(--cta-h) }` không áp dụng, nên thanh CTA che nội dung cuối trang. Kiểm tiêu chí ở mục 6 (`getComputedStyle(header).position === 'static'`).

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

**Bước 6.6 (thanh CTA, đặt trong cột thông tin).** Chèn `<nav class="cta-bar">` vào `<div>` cột thông tin (dòng 92–140 cũ), **ngay sau** khối `{product.variants.length > 0 && (...)}` (dòng 114–137), **trước** `<ShareButton>` (dòng 139). Lý do: spec 6.2 (dòng 484) yêu cầu từ 768px nằm trong cột thông tin ngay dưới chọn biến thể. Không đặt ngoài `<article>`. Dưới 768px, `position: fixed` vẫn đúng vì `.detail-card` không có `transform`, `filter` hay `contain` (`global.css:255–263`).

Markup (dùng `hasCta` và `hasVariants` của bước 6.1):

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
        <a class="btn-outline" href={siteConfig.contact.zaloUrl} data-cta-zalo data-label-default="Nhắn Zalo" data-label-oos="Hỏi khi có hàng">
          {isOos ? 'Hỏi khi có hàng' : 'Nhắn Zalo'}
        </a>
      )}
    </div>
  </nav>
)}
```

Ghi chú: hotline dùng `hotlineTel` (`+84386407120`), hiển thị số dùng `hotlineDisplay` ở footer. Hàng 1 luôn có `.cta-price`. `.cta-context` chỉ có khi có biến thể (spec 6.2).

**Bước 6.7 (ShareButton).** Giữ `<ShareButton title={product.name} />` (dòng 139) ngay sau `<nav class="cta-bar">` của bước 6.6, vẫn trong cột thông tin. Chia sẻ không nằm trong thanh CTA (spec 6.2). Thứ tự trong cột: tên, khối giá, biến thể, thanh CTA, chia sẻ.

**Bước 6.8 (mô tả và specs).** Giữ nguyên dòng 143–164, chỉ đổi cỡ chữ ở CSS (pha 1). Mô tả `white-space: pre-line` (spec 6.2).

**Bước 6.9 (script, thay toàn bộ `<script>` dòng 166–234 cũ).** Kiểm trong phiên v1.2, cần kiểm lại ở pha 6 sau khi sửa file thật: khối TypeScript dưới đây biên dịch sạch dưới `tsc --strict` (`D:/scratch/v12/tsconfig.json`, `pages/handler.ts` là bản sao của khối này, xem mục 9), và đã chạy trong Chrome headless: chọn biến thể hết hàng đổi `.cta-price` và `#price-current` cùng giá, bật badge "Hết hàng", đổi nhãn Zalo sang "Hỏi khi có hàng"; chọn lại biến thể còn hàng khôi phục các giá trị đó. Trang không có biến thể chạy không lỗi (không có `.cta-context`, không có listener biến thể).

```ts
const detailCard = document.querySelector<HTMLElement>('.detail-card');
const defaultImage = detailCard?.dataset.defaultImage ?? '';
const productStatus = detailCard?.dataset.productStatus ?? 'active';

const mainImg = document.getElementById('main-image') as HTMLImageElement | null;
const thumbBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-thumb-url]'));
const variantBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-variant-id]'));
const priceCurrent = document.getElementById('price-current');
const priceOriginal = document.getElementById('price-original');
const priceBadge = document.getElementById('price-badge');
const priceOosBadge = document.getElementById('price-oos-badge');
const ctaPrice = document.getElementById('cta-price');
const ctaContext = document.getElementById('cta-context');
const ctaZalo = document.querySelector<HTMLAnchorElement>('[data-cta-zalo]');
const ctaBar = document.querySelector<HTMLElement>('.cta-bar');

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}₫`;
}

function setMainImage(src: string): void {
  if (!mainImg || !src) return;
  mainImg.onerror = () => {
    mainImg.onerror = null;
    mainImg.src = '/placeholder-product.svg';
  };
  mainImg.src = src;
  thumbBtns.forEach((t) => {
    const on = t.dataset.thumbUrl === src;
    t.classList.toggle('active', on);
    t.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

thumbBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.dataset.thumbUrl) setMainImage(btn.dataset.thumbUrl);
  });
});

variantBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    variantBtns.forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-pressed', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-pressed', 'true');

    const price = Number(btn.dataset.price ?? '0');
    const original = btn.dataset.originalPrice ? Number(btn.dataset.originalPrice) : null;
    const hasOriginal = original !== null && original > price && original > 0;
    const isOos = productStatus === 'out_of_stock' || btn.dataset.status === 'out_of_stock';
    const discount = !isOos && hasOriginal ? Math.round(((original - price) / original) * 100) : 0;

    if (priceCurrent) priceCurrent.textContent = formatVnd(price);
    if (priceOriginal) {
      priceOriginal.textContent = hasOriginal ? formatVnd(original) : '';
      priceOriginal.hidden = !hasOriginal;
    }
    if (priceBadge) {
      priceBadge.textContent = `-${discount}%`;
      priceBadge.hidden = discount <= 0;
    }
    if (priceOosBadge) priceOosBadge.hidden = !isOos;

    if (ctaPrice) ctaPrice.textContent = formatVnd(price);
    if (ctaContext) {
      const name = btn.dataset.variantName ?? '';
      ctaContext.textContent = name ? `Đang xem: ${name} · ${formatVnd(price)}` : '';
      ctaContext.hidden = !name;
    }
    if (ctaZalo) {
      ctaZalo.textContent = isOos ? (ctaZalo.dataset.labelOos ?? '') : (ctaZalo.dataset.labelDefault ?? '');
    }

    setMainImage(btn.dataset.imageUrl || defaultImage);
  });
});

if (ctaBar) {
  const bar = ctaBar;
  const applyCtaHeight = (): void => {
    document.documentElement.style.setProperty('--cta-h', `${bar.offsetHeight}px`);
  };
  new ResizeObserver(applyCtaHeight).observe(bar);
  applyCtaHeight();
}
```

Ghi chú về `isOos` và nhãn: đây là quy tắc của spec 6.2 ("Định nghĩa `isOos`"). Nhãn Zalo đổi theo `isOos`, không theo biến thể đơn lẻ. Mục `ctaContext.hidden` là kiểm rỗng cho dòng "Đang xem" khi không có biến thể (spec 6.2).

**Bước 6.10 (CSS, thanh CTA).** Khối `body.page-product` đã nằm ở bước 4.11 (không lặp lại ở đây, điểm 6 của v1.3). Chỉ thêm `.cta-bar` vào `global.css`:

```css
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

**Bước 6.10b (nút biến thể, 44px trên mobile, spec #71).** Thêm vào `global.css`:

```css
@media (max-width: 767px) {
  .variant-btn {
    min-height: 44px;
  }
}
```

**Bước 6.11 (404.astro, dòng 9).** Đổi `class="share-btn"` thành `class="btn-primary"` (spec 6.3, #36). Không đổi nội dung chữ.

**Bước 6.12 (placeholder-product.svg).** Thay màu theo spec 4.5. Năm thay đổi (điểm 10 của v1.3: bản v1.2 ghi "bốn" nhưng liệt kê năm), mỗi thay đổi là một chuỗi cần thay bằng `file_edit` hoặc sửa tay, không đổi viewBox hay hình dạng:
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

Thêm, trên `dist/san-pham/ao-thun/index.html` (build `seeded`, không cần `integration.sh`):
- Ảnh chính có `onerror` và có `width="840" height="840" fetchpriority="high" decoding="async"` theo thứ tự.
- `.cta-bar` đúng một lần trong HTML.

**Bước 6.15 (tràn ngang: tái hiện, xác định nguồn, sửa, kiểm chứng).** Thay cho kết luận cũ, chỉ dựa trên dữ liệu seed.

**Phương pháp đo (bắt buộc, dùng ở mọi bước đo tràn):**
- Đo bằng CDP `Emulation.setDeviceMetricsOverride` với `width=375`, `height=667`, `deviceScaleFactor=1`, `mobile=true` (script `D:/scratch/cdp.mjs`, cần Chrome với `--remote-debugging-port=9333`). **Không** đo bằng `--window-size`: Chrome headless giới hạn cửa sổ tối thiểu 500px (đo được `innerWidth=500` khi yêu cầu 375).
- Đọc `innerWidth`, `documentElement.clientWidth`, `documentElement.scrollWidth`. Trang không tràn khi `scrollWidth <= clientWidth` và `innerWidth == clientWidth` (không có thanh cuộn).
- **Đo trên build sạch.** Không chèn phần tử nào vào trang đo. Số liệu v1.2 (615px) là artifact: phần tử `<pre id="probe">` do bộ đo chèn vào.
- **Đo `clientWidth` đúng.** Trên cửa sổ desktop, thanh cuộn 15px làm `clientWidth` = 360 thay vì 375. Số 360 ở các đo cũ là hệ quả của thanh cuộn, không phải lỗi trang. Đo ở `mobile=true` để `innerWidth = clientWidth = 375`.

**Kết quả đo (phiên v1.3, bằng CDP ở 375px, không có thanh cuộn):**

| Trang (build) | `innerWidth` | `clientWidth` | `scrollWidth` | Kết luận |
|---|---|---|---|---|
| `/` (seeded, baseline) | 375 | 375 | 375 | Không tràn |
| `/san-pham/mu-luoi-trai/` (seeded, baseline) | 375 | 375 | 375 | Không tràn |
| `/san-pham/ao-thun/` (seeded, baseline) | 375 | 375 | 375 | Không tràn |
| `/san-pham/ten-dai-khong-khoang-trang/` (edge-long, baseline) | 950 | 375 | 950 | **Tràn 575px** |
| Cùng trang, sau vá CSS (bước 6.16) | 375 | 375 | 375 | Không tràn |

**Nguồn tràn đã xác định (bằng CDP, không suy đoán):**
1. `.detail-card` dùng `grid-template-columns: 1fr` (`global.css:261`). `1fr` là `minmax(auto, 1fr)`, nên cột nở theo min-content của con. Đo: cột rộng **914.672px** trong card rộng 343px.
2. Chuỗi 66 ký tự không khoảng trắng trong `h1.detail-title`, `.price-box`, `.share-widget` và `nav.breadcrumb > span` không có chỗ ngắt dòng. Đo breadcrumb: `span` rộng 510px, `white-space: normal`, `overflow-wrap: normal`.

**Điều chưa kiểm:** chưa kiểm trên iPhone hay Android thật (Zalo in-app dùng WebView, có thể khác Chrome).

**Bước 6.16 (sửa CSS gây tràn, thuộc pha 6 vì `.detail-card` và breadcrumb nằm ở trang chi tiết).** Sửa trong `storefront/src/styles/global.css`:

1. `.detail-card` (`global.css:255–263`): `grid-template-columns: 1fr;` thành `grid-template-columns: minmax(0, 1fr);` (dùng cùng mẫu với `.product-grid`, `global.css:138`).
2. Thêm `overflow-wrap: anywhere;` cho các selector sau (đây là phần chèn thêm, không thay đổi thuộc tính khác): `.detail-title` (`:308`), `.description-text` (`:436`), `.specs-table td` (`:422`), `.variant-btn` (`:363`), `.breadcrumb` (`:245`, thêm vào danh sách của reviewer vì đo thấy `span` tràn).

Kiểm chứng đã làm trên **bản sao** của `storefront` (không sửa `storefront/src`), không phải trên nguồn: tiêu chí bước 6.16 **chỉ đạt khi đo lại trên `storefront/src/styles/global.css` sau khi áp sửa vào nguồn** (chưa làm, chưa áp). Kết quả trên bản sao: sau khi áp hai thay đổi trên, ca edge-long đo `scrollWidth = 375`, cột `.detail-card` 305px. Trước khi vá: 950 và 915px. Ghi chú: bản sao vá bằng cách nối rule vào cuối file CSS đã build, vì selector đã minify không khớp ổn định. Khi thực thi, sửa file nguồn rồi build lại.

**Tiêu chí kiểm chứng bước 6.16:** sau khi áp vào `storefront/src/styles/global.css` và build, đo CDP ở 375px trên `/san-pham/ten-dai-khong-khoang-trang/` (cần ca `edge-long` của stub, mục 2.6): `scrollWidth = clientWidth = 375`, và trên `/san-pham/ao-thun/` không đổi (vẫn 375).


**Tiêu chí chấp nhận pha 6:**
- Các lệnh grep ở 6.14 cho kết quả đúng.
- **Trạng thái ngưỡng CTA (D31, mục 3a):** chờ D31 trước khi bắt đầu pha 6 (mục 2.0). Số đo `.cta-bar` ở mục này dùng để chuẩn bị quyết định, không tự quyết ngưỡng.
- **Đo `.cta-bar` ở 375px**, điều kiện: `env(safe-area-inset-bottom) = 0` (CDP `Emulation`). Đo thật phiên v1.3: **95px**, `position: fixed` (`ctah2.mjs`). Nếu chủ sản phẩm chọn giữ 120px kể cả safe-area, cần đo thêm trên iPhone thật (mục 6, hạng mục iPhone). Giả lập safe-area 34px (cộng padding 34px vào đáy, đây là công thức `calc(8px + env(...))` khi `env = 34px`) đo được **129px**, vượt 120px. Giả lập này không thay thế đo thật.
- Chọn biến thể ở 375px: `#price-current` và `.cta-price` cùng giá; nhãn Zalo đổi giữa "Nhắn Zalo" và "Hỏi khi có hàng" theo `isOos`; `href` không đổi (#77).
- `body` trên `/san-pham/ao-thun/` có class `page-product` (bước 6.1b), và `getComputedStyle(header).position === 'static'` (spec #8, #67). Kiểm bằng CDP, không chỉ grep.
- Không tràn ngang ở 375px thật (CDP, `innerWidth = clientWidth = 375`), **trên bản sao đã vá (xem dưới: tiêu chí chỉ đạt khi đo trên nguồn)**: `scrollWidth <= clientWidth` trên `/`, `/san-pham/ao-thun/`, `/san-pham/mu-luoi-trai/`, và ca `/san-pham/ten-dai-khong-khoang-trang/` của build `edge-long` (mục 2.6, bảng mode). Kết quả đo phiên v1.4: nguồn chưa vá 950px, nguồn đã vá 375px (ca `edge-long`), trang chủ và ao-thun không tràn.
- Lưới 2/3/4 cột và chip rỗng: kiểm ở pha 5, không ở pha 6.

**Cổng pha 6 (điều kiện đóng pha):**
1. Cổng chung (`npm run lint`, `npm run format:check`, `npm run check`, `npm test`).
2. Gate pha 6 (mục 6.17): `page-product`, `.cta-bar` đúng một lần, `classList.add('js')`, và `role="status"` đều có trong `dist` đã build.
3. Tiêu chí CDP ở trên, gồm tràn ngang và `header` static.
4. Quyết định ngưỡng `.cta-bar` đã ghi (D31). Chưa có quyết định thì pha 6 chưa được bắt đầu (mục 2.0).

`integration.sh` **không** là điều kiện của pha 6. Điều kiện của #78 vẫn thuộc pha 4 (mục 4).


**Bước 6.17 (gate pha 6, kiểm bổ sung).** Thêm vào `gate.sh` (mục 2.6b) đoạn kiểm sau, chạy khi `dist` là build có pha 6 (`seeded`):

```bash
# Gate pha 6: chỉ chạy khi MODE là seeded (mode khác không có san-pham/ao-thun). Tránh FAIL giả ở empty.
[ "$MODE" = seeded ] || exit 0
cd "$ROOT/storefront/dist" || exit 1
grep -q 'class="page-product"' san-pham/ao-thun/index.html || { echo "GATE FAIL pha 6: thiếu page-product trên body (ao-thun)"; exit 1; }
n=$(grep -o 'class="cta-bar"' san-pham/ao-thun/index.html | wc -l)
[ "$n" -eq 1 ] || { echo "GATE FAIL pha 6: .cta-bar có $n lần (cần 1)"; exit 1; }
echo "GATE OK (pha 6 kiểm bổ sung)"
```

Chưa chạy đoạn này trên bản pha 6 thật (pha 6 chưa làm). Kiểm trên bản mô phỏng là có thể, và phải làm trước khi tin vào nó.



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

**Cổng pha 7:** cổng chung, gate pha 6 (mục 6.17), và các mục hero và og:image ở trên. `integration.sh` là cổng pha 4 (#78); pha 7 chỉ cần #78 đạt trước khi merge `main`.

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

Mỗi rủi ro có cách kiểm và cách xử lý nếu sai. "Chưa kiểm được ở bước này" nghĩa là cần thiết bị hoặc môi trường khác.

| # | Rủi ro / điểm mở | Cách kiểm chứng | Xử lý nếu sai |
|---|---|---|---|
| R1 | `<script is:inline>` trong `<head>` có được Astro giữ nguyên không (spec #74) | Sau build: `sed -n '/<head>/,/<\/head>/p' storefront/dist/index.html` có `classList.add('js')`, không có `type="module"` hay `src` | Nếu Astro vẫn gom, dừng pha 4 và ghi lại. Không chuyển sang `<script>` thường (mất cơ chế `js`, spec #74) |
| R2 | `display: contents` trên `<details>` ở desktop, khác nhau giữa Chrome và Safari (spec 6.1 mục 5) | Kiểm tay Chrome và Safari từ 768px. `summary` ẩn, cả hai select hiện, cùng một hàng | Nếu Safari lỗi: bỏ `contents`, để `<details>` là khối, và đặt `open` cố định ở desktop |
| R3 | Toast `role="status"` luôn trong DOM có được trình đọc màn hình đọc không (spec #57) | Kiểm tay NVDA (Windows) và VoiceOver (iOS, macOS), spec mục 9 | Chưa kiểm được ở bước này nếu không có thiết bị. Ghi rõ "chưa kiểm" |
| R4 | `[hidden]` bị `display` của class khác ghi đè | Pha 1 có `[hidden] { display: none !important; }`. Kiểm `#empty-state` có `hidden` khi có sản phẩm trong `dist/index.html` | Nếu vẫn thấy: kiểm rule nào có `display` cao hơn trong DevTools |
| R5 | `onerror` viết trong markup Astro có bị escape dấu `'` không | `grep -n "onerror" storefront/dist/san-pham/ao-thun/index.html`: chuỗi `this.onerror=null;this.src='/placeholder-product.svg'` phải nguyên vẹn | Nếu bị escape: dùng `addEventListener('error', ...)` trong `<script>` |
| R6 | Chiều cao header ở 375px: đo 101px (không nav), 117px (một link, P0), 155px (ba link) | Đo sau pha 4 với CSS thật, ghi số. Ngưỡng 130px là đề xuất chờ chủ sản phẩm quyết (D17, mục 3a). Không chặn pha 4, không chặn pha 5. Nếu số đo trên 130px và chủ sản phẩm chọn đổi, điều đó là điều kiện trước khi merge `main` | Không đặt ngưỡng cứng trong code. Quyết định thuộc chủ sản phẩm, không thuộc plan |
| R7 | Ảnh hero PNG 1,4 MB (A6) làm LCP chậm | DevTools Performance, 375px, mạng chậm. Ghi số | Ghi nhận. Không nén, không resize trong plan này (A6, #66). Nén là việc riêng |
| R8 | D25: ẩn `.header-search` khi catalog lỗi là phần mở rộng so với spec #48 | Chặn `/catalog.json`, tải lại, kiểm `.header-search` ẩn | Chủ sản phẩm có thể bác. Khi đó bỏ dòng ẩn trong `catch` (bước 5.6) và chấp nhận ô tìm kiếm không hoạt động khi catalog lỗi (ghi nhận là rủi ro UX) |
| R9 | `ShareButton.astro:30` có hint `execCommand` deprecated (có sẵn) | `npm run check` vẫn 0 errors | Không gỡ trong plan này. Ghi hint còn |
| R10 | og:image 16:9 khác 1,91:1 (A10, #72) | Công cụ debug của Facebook hoặc tương đương nếu có. Zalo chưa kiểm | Ghi nhận. Không tạo ảnh mới |
| R11 | `scripts/integration.sh` chưa chạy được trên Windows Git Bash (chưa kiểm). Script ghi đè ba file cấu hình local | Chạy lần đầu, `git status` trước và sau. Không được còn `*.integration-bak`, và không có `worker/wrangler.toml`, `worker/.dev.vars`, `storefront/.env` mới ngoài ý muốn | Nếu lỗi do Windows (kill process tree, đường dẫn): ghi lỗi, chuyển sang job CI `integration` (mục 4). Trạng thái "chưa đạt #78" đến khi một trong hai đường có exit 0 |
| R12 | Spec v1.5 chưa được duyệt; chưa có builder check độc lập (spec 8.4) | Chủ sản phẩm xác nhận spec trước khi merge (mục 2.0) | Không merge vào `main` khi spec chưa duyệt. Pha 1 đến 6 vẫn làm được trên nhánh local |
| R13 | Q1 đến Q5 chưa trả lời (tagline, hero, og:image, địa chỉ, favicon) | Mục 10 của spec | Pha 1 đến 6 ship được khi Q2 chưa duyệt (spec 8.5). `description` vẫn là tên shop (spec 5.1) |
| R14 | Nhãn nav (D2), nhãn "Đang lọc" (D5) là quyết định của plan | Chủ sản phẩm duyệt cùng spec (mục 3a) | Đổi trong `index.astro` và `BaseLayout.astro` |
| R15 | Mâu thuẫn spec về hero: spec 6.4 đặt hero trong `index.astro`, spec 8.5 chỉ nêu hero ở pha 7. D7 chọn pha 5 | Đối chiếu spec 6.4 (`storefront/src/pages/index.astro`, dòng bảng) và 8.5 pha 7 | Nếu chủ sản phẩm muốn pha 7: chuyển markup và CSS hero (bước 5.2 và 5.5 mục 2) sang pha 7. Phải sửa spec 8.5 và 6.4 |
| R16 | Lỗi và mâu thuẫn trong spec v1.5 cần sửa khi duyệt | Danh sách: (a) spec 6.1 mục 5 và dòng 383 có `return` cấp module (TS1108), plan đã thay bằng `init()` (D28); (b) spec #48 cần ghi thêm `.header-search` (D25); (c) spec 6.4 và 8.5 mâu thuẫn về hero (D7); (d) spec #68 và 6.1 mục 5 nói "ẩn" trong khi D10 render có điều kiện, hành vi giống nhau | Sửa spec khi chủ sản phẩm duyệt. Plan không tự sửa spec |
| R17 | Header sticky chiếm chiều cao lớn trên 375×667 (117px kịch bản P0 khoảng 17% chiều cao màn hình; 155px khoảng 23%) | Đo trên thiết bị thật (mục 6). Ghi cảm nhận | Chủ sản phẩm chọn trong mục 3a: giữ sticky, rút gọn header, hoặc đảo #40 (cần ký spec) |
| R18 | #78 chưa đạt (chưa có exit 0 của `integration.sh`), trong khi mục 2.0 gắn điều kiện "cổng pha trước đạt" cho pha sau | Pha 5 làm trên nhánh khi #78 chưa đạt, theo D32. Không merge `main` khi #78 chưa đạt. Kiểm lại bằng `integration.sh` hoặc job CI `integration` trước khi merge | Nếu điều phối không chấp nhận D32, pha 5 chờ #78 đạt. Quyết định chờ điều phối |

---

## 6. Checklist kiểm thử thủ công

Căn cứ: spec mục 9. Mục này chỉ liệt kê việc làm tay. Mỗi mục ghi kết quả thật (đạt, lỗi, hoặc "chưa kiểm") vào báo cáo cuối. Không ghi "đạt" cho mục chưa làm.

Ba lệnh dùng nhiều trong DevTools console:
- Không tràn ngang: `document.documentElement.scrollWidth <= document.documentElement.clientWidth` (phải là `true`).
- Chiều cao thanh CTA: `document.querySelector('.cta-bar')?.offsetHeight`.
- Chiều cao header: `document.querySelector('.site-header')?.offsetHeight`.

| Hạng mục | Cách làm | Điều kiện đạt | Ghi chú thiết bị |
|---|---|---|---|
| 375px, trang chủ | CDP `Emulation` 375×667 (mục 6.15), `astro preview` với seeded | Không tràn ngang (`scrollWidth <= clientWidth`, `innerWidth = clientWidth = 375`). Ghi chiều cao header (R6). Không có `.cta-bar` ở trang chủ | Ghi số. Không chặn cứng. Ngưỡng 130px là đề xuất chờ chủ sản phẩm quyết (D17, mục 3a). Không phải điều kiện pha 4 |
| 375px, trang chi tiết | `/san-pham/ao-thun/` | Không tràn ngang. Giá, dòng "Đang xem", hai nút 44px nằm gọn. `.cta-bar` ≤ 120px (#59) | Ngưỡng 120px là của spec, giữ nguyên |
| 414px | Cùng cách, 414×896 | Không tràn ngang trên trang chủ, trang chi tiết có tên dài (nhập tên thử), 404, empty state | Spec mục 9 |
| Desktop 1024px | Responsive 1024×768 | `#filter-details` `open`, `summary` ẩn, chip và hai select cùng hàng. Lưới **4 cột** sau pha 5 (hiện trạng baseline đo được **5 cột**, `global.css:149–151`) | Chrome và Safari (R2) |
| Safari iOS và Zalo in-app | Mở bản preview trên iPhone, gửi link vào Zalo | `.cta-bar` đúng vị trí, không che footer. `navigator.share` thường không có, chia sẻ rơi về clipboard (A7). `env(safe-area-inset-bottom)` đúng (A11) | Cần thiết bị thật. Nếu không có, ghi "chưa kiểm" |
| Trình đọc màn hình | NVDA trên Windows: bấm Chia sẻ, nghe thông báo. VoiceOver cho iOS, macOS | "Đã sao chép liên kết" được đọc (R3) | Cần thiết bị. Không tự động hóa |
| Focus trên hero | Tab tới nút CTA của hero khi có `hero.title` (sau pha 7) | Viền focus màu trắng (`--on-primary`), đo ≥ 3:1 (#60) | Chỉ có sau pha 7. Trước đó ghi "không áp dụng" |
| Ảnh lỗi (lưới) | DevTools Network: chặn một URL `media.example.test` của `ao-thun`, tải lại trang chủ | Thẻ hiện placeholder một lần, không lặp | Kiểm cả lần tải đầu (SSR) |
| Ảnh lỗi (chi tiết) | Chặn ảnh chính của `ao-thun`, tải lại trang chi tiết | Placeholder một lần (`onerror` markup SSR, R5) | |
| Ảnh lỗi (đổi biến thể) | Chọn biến thể có `image_url` bị chặn | Placeholder một lần, không lặp (#30) | |
| Empty (lọc ra 0) | Gõ `zzzzz` trên trang chủ seeded | `#empty-state` hiện, không có `.product-card` nào hiển thị, nút "Xóa bộ lọc" đưa về mặc định | |
| Products rỗng | `STUB_MODE=no-products` (mục 2.6) | `#empty-state` hiện "Chưa có sản phẩm để hiển thị.", không có nút, không có `.filter-bar`, không có `#product-grid` hiển thị (#68) | |
| Khoảng giá | `STUB_MODE=price-spread`: chọn `3–10 triệu`, `10–20 triệu`, `Từ 20 triệu` | Mỗi lựa chọn chỉ hiện đúng một sản phẩm (mục 2.7) | |
| Thiếu cấu hình liên hệ | Tạm sửa `storefront/src/site.config.ts`: đặt `hotlineTel` là `''`, build và kiểm. Rồi khôi phục bằng `git restore storefront/src/site.config.ts`. Không commit | Nút Gọi điện ẩn, `.cta-bar` vẫn có nút Zalo. Footer không có dòng trống, không có link `tel:` rỗng (spec mục 7). Thử riêng `zaloUrl` tương tự | Thử riêng từng trường |
| Catalog lỗi | Chặn `/catalog.json` trong DevTools, tải lại trang chủ (seeded) | `.filter-bar`, `#khong-gian`, `.header-search` ẩn. Lưới SSR đủ sản phẩm (#48, D25) | |
| Tắt JS | DevTools tắt JavaScript, tải lại trang chủ | `.filter-bar` ẩn (`html:not(.js)`), lưới SSR đủ (#65) | |
| Một H1 | `document.querySelectorAll('h1').length` trên trang chủ, cả có và không có hero | Bằng `1` (#56, D24) | |
| Lưới 2/3/4 cột | Responsive 375×667, 768×1024, 1024×768: đo `getComputedStyle(.product-grid).gridTemplateColumns` | 2 cột ở 375px, 3 cột ở 768px, 4 cột ở 1024px (spec #26). **Baseline đo: 2 / 4 / 5 cột** (chưa đạt, sửa ở pha 5, bước 5.1) | Đo lại sau pha 5 |
| Chip rỗng bị ẩn | `STUB_MODE=sparse-category` (mục 2.6), trang chủ | Chỉ hiện chip "Có hàng" và "Tất cả"; "Chưa có hàng" không có trong DOM (spec #49). **Baseline đo: chip "Chưa có hàng" vẫn render** (chưa đạt, sửa ở pha 5 bằng `visibleCategories`) | Đo lại sau pha 5 |
| Trang chi tiết không biến thể | `/san-pham/khong-anh-mo-ta/` (build `edge`) | Không có `.variant-section`, không có `#cta-context`, không lỗi console, `.cta-bar` có nút Gọi và Zalo (sau pha 6) | **Baseline đo: không có `.variant-section`, không có `.cta-bar` (chưa có thanh CTA, pha 6 sẽ thêm)** |
| Mọi biến thể hết hàng | Sản phẩm có biến thể đều `out_of_stock` (stub `edge` mở rộng hoặc sửa dữ liệu thử) | Badge `Hết hàng` hiện, nhãn Zalo "Hỏi khi có hàng", giá hiện đúng: `displayMinPrice` lấy min trong toàn bộ biến thể (`catalog.ts:105–106`, khi không còn biến thể active) | Cần thêm biến thể hết hàng vào stub nếu chưa có |
| Sản phẩm hết hàng có biến thể active | `het-hang-co-bien-the` (`edge`): product `out_of_stock`, biến thể `active` | Badge `Hết hàng` vẫn hiện (product thắng, spec mục 7). **Đã kiểm trên build: `#price-oos-badge` có trong HTML** | |
| Sản phẩm không ảnh, không mô tả | `khong-anh-mo-ta` (`edge`) | Ảnh chính là `/placeholder-product.svg`, không có section "Mô tả sản phẩm", không lỗi. **Đã kiểm: `main-image` src là placeholder, không có `description-text`** | |
| Header static trên chi tiết | `/san-pham/ao-thun/` (sau bước 6.1b) | `getComputedStyle(.site-header).position === 'static'`, `body.className === 'page-product'`. **Baseline đo: `sticky`, body không có class** (chưa đạt, sửa ở bước 6.1b) | Đo lại sau pha 6 |
| Toast không đè CTA | `/san-pham/ao-thun/` ở 375px, kích hoạt "Chia sẻ" | Toast có `bottom` = `--cta-h` + 16px (`calc`), không chồng lên `.cta-bar` (đo `toast.getBoundingClientRect().bottom <= cta.top`) | Cần đo sau pha 4 và 6 |
| Hero có title nhưng không có ảnh | `siteConfig.hero.title` có giá trị, `hero.image` rỗng (cấu hình thử, không commit) | Nền `--secondary`, chữ `--primary`, không `.hero-overlay`, không `.hero-img`, một H1 (spec 5.2, #56) | Thử bằng cách sửa `site.config.ts` tạm, rồi `git restore` |
| Tương phản | Script inline tính lại bảng mục 4.1 (không lưu repo) | Mọi cặp chữ ≥ 4,5:1 (spec #54, #64). Đã đo ở bước lập plan, khớp spec | |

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
2. Không merge vào `main`, không push trong plan này. Cổng pha 4 là `integration.sh` (mục 4): đường local trên Git Bash hoặc job CI `integration`, cái nào có exit 0 trước. Đến khi có một trong hai, #78 chưa đạt và không merge `main`.
3. Trước khi merge (sau pha cuối đã duyệt, hoặc khi dừng ở pha đã duyệt):
   - `git fetch origin` rồi `git rev-parse --short origin/main`.
   - Nếu khác `0398961`, rebase nhánh lên `origin/main` trước khi merge (spec 8.3). Hiện không cần rebase.
   - Chạy lại toàn bộ cổng chung và `bash scripts/integration.sh` sau rebase.
4. Báo cáo cuối cần có: `.cta-bar` đo ở 375px, `--header-h` đo ở 375px, kết quả script tương phản, kết quả từng mục mục 6 (đạt, lỗi, hoặc chưa kiểm), và danh sách R đã xử lý hoặc còn mở.
5. Checkbox không dùng làm bằng chứng hoàn thành (spec mục 8.3, "Chưa xác minh"). Bằng chứng là kết quả lệnh và file thật.

---

## 9. Phụ lục: đối chiếu review v1.1 → v1.4

Review độc lập của v1.1 (commit `7728f29`, kết luận READY WITH MINOR EDITS) có 8 điểm bắt buộc và các điểm quyết định mặc định. Mỗi điểm đã kiểm lại bằng file thật, số đo, hoặc `tsc --strict` trước khi sửa. Không điểm nào bị bác bỏ hoàn toàn.

| Điểm | Kiểm chứng (bằng chứng) | Xử lý trong v1.2 |
|---|---|---|
| 1 (Cao) thiếu `pageClass` | Đúng. `[slug].astro:38–44` không có `pageClass`. Đo baseline: body không có class, header `sticky`. Sau khi thêm class (bản sao có CSS): header `static`, 52px | Bước 6.1b. Tiêu chí `getComputedStyle` trong mục 4 pha 6 |
| 2 (Cao) handler không có code | Đúng. Bước 6.9 chỉ có gạch đầu dòng. Đã viết code đầy đủ, `tsc --strict` sạch, và chạy trong Chrome headless: biến thể hết hàng đổi giá, badge, nhãn Zalo; biến thể còn hàng khôi phục; trang không biến thể không lỗi | Bước 6.9 đầy đủ code |
| 3 (Cao) cổng pha 4 không có đường local | Đúng. Đã dựng stub `empty` và `seeded`, `gate.sh` chạy: cả hai exit 0 với `ci-assert OK`. Kiểm âm: `ci-assert empty` trên `seeded` FAIL đúng (exit 1). Fail-closed: `BUILD_API_KEY=` rỗng cho `Refusing to deploy` | Mục 4 cổng pha 4 (đường chính local, đường tùy chọn CI). Mục 2.6b (script) |
| 4 (Cao) thiếu tiêu chí spec 9 | Đúng. Đã bổ sung 9 hàng: lưới 2/3/4, chip rỗng, không biến thể, mọi biến thể hết hàng, hết hàng có biến thể active, không ảnh/mô tả, header static, toast không đè CTA, hero title không ảnh. Hai hàng đã đo baseline: lưới 2/4/5 (chưa đạt), chip rỗng vẫn render (chưa đạt) | Mục 6 checklist |
| 5 (Cao) header 140px không căn cứ, đề xuất đảo #40 | Một phần. Ngưỡng 140px đã bỏ. Đo baseline 101px (không nav), **117px** (một link, P0), **155px** (ba link). Kịch bản "114px cùng hàng logo" **không xảy ra** với `.header-inner` hiện tại: nav luôn xuống hàng riêng. Đề xuất không sticky **không áp dụng**: đảo #40 là đổi ràng buộc (spec 8.1) | D17 (giữ sticky, hai số đo), R6, R17, mục 3a. Quyết định chờ chủ sản phẩm |
| 6 (TB) spec #42 mâu thuẫn #65 | Đúng, xác nhận bằng văn bản spec (#42 và #65 và spec 6.1 mục 5) | Mục 3a (dòng #42 vs #65). Đưa sửa #42 vào đợt duyệt spec. Plan theo #65 |
| 7 (TB) baseline phải nêu nguồn số đo | Đúng. Đã chạy lại 4 gate trong phiên v1.2: lint exit 0, format exit 0, check 0 errors 1 hint, test 19 pass | Mục 2.3 ghi "trong phiên lập plan v1.2" và yêu cầu chạy lại trước pha 1 |
| 8 (TB) `integration.sh` đếm sai | Đúng. `wc -l` 126, `grep -c ''` 127. Dòng cuối `echo "integration OK"` không có newline nên `wc` đếm thiếu | Mục 2.5: 127 dòng, ghi cả hai cách đếm |

**Điểm 15, 16 (quyết định chờ xác nhận, từ v1.1):** D25 (ẩn `.header-search` khi catalog lỗi) và D2 (nhãn nav) giữ là mặc định chờ xác nhận, theo mục 3a. Wording spec #48 cần sửa khi duyệt (R16).

**Điều tra tràn ngang 615px (yêu cầu bổ sung của điều phối):** không tái hiện được trên build sạch. Số 615 là artifact của bộ đo (phần tử `<pre>` chèn vào trang đo). Quy trình và bằng chứng ở bước 6.15. Chưa kiểm được trên thiết bị thật ở 375px.

**Ghi chú phương pháp:** các số đo trong v1.2 đều lấy từ phiên lập plan này, không từ phiên trước. Một số số đo đầu tiên (kể cả 615px, 114px, và `(anon)`) sai do bộ đo hoặc giả định, và đã được đo lại hoặc sửa. Plan không dùng số nào chưa kiểm lại.

**Mục đã đổi, ngoài điểm review:** điều kiện bắt đầu (mục 2.0): pha 1 và 3 bắt đầu sau khi reviewer xác nhận v1.2; pha 2, 4, 5, 6 theo thứ tự. Không đợi Q1–Q5.

**Đối chiếu review v1.3 → v1.4 (bằng chứng, không suy đoán):**

| Điểm | Kiểm chứng | Xử lý trong v1.4 |
|---|---|---|
| 1 (Cao) gate pha 4 kiểm thứ của pha 6 | Đúng. `gate.sh` dòng 269–271 kiểm `page-product` và `.cta-bar`. Trên code hiện tại `page-product`, `pageClass`, `cta-bar` đều không có trong `storefront/src`. Gate pha 4 sẽ FAIL dù pha 4 đã làm xong | Gate pha 4 (mục 2.6b) chỉ kiểm `js` trong `<head>` và `role="status"`. Đã chạy: FAIL đúng lý do `thiếu cờ js` trên baseline, PASS trên bản mô phỏng pha 4. Gate pha 6 (bước 6.17) kiểm `page-product` và `.cta-bar` ×1; đã kiểm FAIL/PASS/FAIL |
| 2 (Cao) bốn chỗ nói khác nhau về `integration.sh` | Đúng. Có nhiều chỗ mâu thuẫn ở các bản trước | Định nghĩa duy nhất ở mục 4 (cổng pha 4). Các chỗ khác tham chiếu. Pha 6 và 7 không yêu cầu `integration.sh` mới |
| 3 (Cao) `edge-long` không tái lập được | **Một phần sai.** Stub hiện tại có `edge-long` trong `MODES` và trả HTTP 200 với `x-stub-mode: edge-long` (đã kiểm). Lỗi đúng là plan không ghi mode này và lệnh tái lập | Thêm mode vào bảng 2.6, lệnh `curl` có kiểm header và 401 (mục 2.6). Đo lại 950 → 375 trên nguồn: chưa vá 950px, đã vá 375px (cùng quy trình) |
| 4a (Cao) ngưỡng CTA 120px | Đúng. Plan cho phép đóng pha 6 khi safe-area = 0 | D31 (mục 3a): chủ sản phẩm quyết. Chờ D31 trước khi bắt đầu pha 6 |
| 4b (Cao) ngưỡng header 130px | Đúng. Mục 8 không có điều kiện merge; R6 mâu thuẫn "dừng pha 5" | D17 và R6: đề xuất chờ chủ sản phẩm, quyết trước merge `main`. Bỏ "dừng pha 5" |
| 5 (TB) căn cứ mục 2.0 | Đúng | Mục 2.0 viết lại theo review v1.3 |
| 6 (TB) tiền đề pha 5 | Đúng, mâu thuẫn với 2.0 | R18 và D32: lựa chọn quy trình, chờ điều phối |
| 7 (TB) đường dẫn cố định | Đúng (dòng 225–226 của v1.3) | Gate dùng `git rev-parse` và `SCRATCH_DIR`/`REPO_ROOT`; kiểm: không có đường dẫn cứng |
| 8 (TB) script tương phản không tái lập | Đúng: không có trong repo hay scratch | Lưu tại `D:/scratch/contrast/contrast.js`, chạy được; kết quả 14 cặp đã in (2 FAIL đúng dự kiến). Ghi lệnh ở mục 6 |
| 9 (Thấp) hai khối `body.page-product` | Đúng ở v1.2, đã xử lý ở v1.3. Hiện chỉ còn ở bước 4.11 (dòng 834–838) | Giữ một khối ở 4.11. Bước 6.10 chỉ thêm `.cta-bar` |
| 10 (Thấp) D26 chưa vào danh sách đợt duyệt spec | Đúng | D26 ở mục 3a: đề xuất sửa spec 4.2 |
| 11 (Thấp) "ngưỡng mềm" | Đúng | Đổi thành ngưỡng cứng 120px có điều kiện (D31) |
| 12 (Thấp) số dòng | Đã kiểm: `[slug].astro` 235, `ci-assert.mjs` 116, `integration.sh` 126 theo `wc`, 127 theo `grep -c ''` (dòng cuối không có newline) | Ghi đúng cách đếm ở mục 2.5 |

**Quyết định đang chờ chủ sản phẩm (không chặn pha 1 và 3):** D2 (nhãn nav), D17 và R6 (ngưỡng header 130px, quyết trước merge `main`), D24 (H1 28px khi không có hero), D25 (ẩn `.header-search` khi catalog lỗi, sửa wording spec #48), D26 (sửa spec 4.2), #42 vs #65 (sửa spec #42), #73 (`mode: 'space'` trong P0), D31 (ngưỡng `.cta-bar` 120px, **chặn đóng pha 6**), D32 (pha 5 trên nhánh khi #78 chưa đạt, **chờ điều phối**).

**Đối chiếu review v1.4 → v1.5 (bằng chứng):**

| Điểm | Kiểm chứng | Xử lý trong v1.5 |
|---|---|---|
| 1 (Bắt buộc) stub nhúng thiếu `edge-long` | Đúng. Khối nhúng dừng trước `'edge-long'` (phân kỳ ở ký tự 2691). File đĩa SHA256 `48c0636b5ad983d02c548c88f13878869a0c183a49699ad3b603571f00c04279` | Mục 2.6: thay bằng nội dung file đĩa (khớp byte, 4618 ký tự). Lệnh `sha256sum` ghi ở mục 2.6. Lệnh tái lập có bước dừng tiến trình trên 8790 bằng PID từ `netstat`. Chạy thật: `edge-long`+key → HTTP 200, `x-stub-mode: edge-long`; không key → 401; mode sai+key → 500; không còn listener trên 8790 |
| 2 (Bắt buộc) "CI là cổng chuẩn" | Đúng: ba chỗ (2.5 dòng 98, R11, mục 8) | Đều trỏ về định nghĩa ở mục 4: `integration.sh` local hoặc CI `integration`, exit 0. `gate.sh` là kiểm bổ sung |
| 3 (Bắt buộc) trạng thái pha 6 | Đúng: mục 2.0 nói chờ D31 trước khi bắt đầu, nhưng các chỗ khác nói "không đóng" | Chọn cách của điều phối: **chờ D31 trước khi bắt đầu pha 6**. Đồng bộ mục 2.0, tiêu chí pha 6, D31, bảng điểm v1.4 |
| 4 (Bắt buộc) "nguồn đã vá" | Đúng: số 950→375 đo trên bản sao. `global.css` dòng 261 vẫn `1fr`, `storefront/src` không đổi | Nhãn đổi thành "bản sao đã vá". Tiêu chí 6.16 chỉ đạt khi đo trên nguồn sau khi áp |
| 5 (Nhỏ) lưới gốc "2→3→4" | **Không khớp file.** Không có chuỗi "2→3→4" làm gốc trong plan. Bước 5.1 ghi đích đúng nhưng không nêu rõ hiện trạng gốc (4 và 5 cột). HEAD là 2→4→5 (`global.css` 138, 144, 151) | Bước 5.1 ghi hiện trạng 2→4→5 và đích 2→3→4 (spec #26) |
| 6 (Nhỏ) guard gate pha 6 | Đúng: không có guard, FAIL giả ở `empty` | Thêm `[ "$MODE" = seeded ] || exit 0` |
| 7 (Nhỏ) "điều kiện merge" 130px | Đúng: dòng checklist gọi 130px là điều kiện merge, không có định nghĩa ở mục 8 | Ghi là đề xuất chờ chủ sản phẩm (D17) |
| 8 (Nhỏ) số contrast | Đo lại: overlay 0.70 = **5,55:1**, 0.65 = **4,74:1** (script `D:/scratch/contrast/contrast.js`). Spec #55 ghi 5,58 (v1.3) và #64 làm tròn 5,5 | Plan ghi 5,55. Đề xuất sửa spec #55 và #64 ở đợt duyệt spec |
