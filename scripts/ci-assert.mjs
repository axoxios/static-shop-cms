// Assert the built storefront in <distDir> matches the expected integration state.
// Usage: node scripts/ci-assert.mjs <empty|seeded> <distDir>
import fs from 'node:fs';
import path from 'node:path';

const [mode, distDir] = process.argv.slice(2);
if (!mode || !distDir || !['empty', 'seeded'].includes(mode)) {
  process.stderr.write('Cú pháp: node scripts/ci-assert.mjs <empty|seeded> <distDir>\n');
  process.exit(1);
}
const root = path.resolve(distDir);
const failures = [];

function assert(cond, message) {
  if (!cond) failures.push(message);
}

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function exists(rel) {
  return fs.existsSync(path.join(root, rel));
}

// --- shared checks ---
assert(exists('index.html'), 'index.html không tồn tại.');
assert(exists('robots.txt'), 'robots.txt không tồn tại.');
if (exists('robots.txt')) {
  assert(
    /^Sitemap: https?:\/\/\S+\/sitemap-index\.xml$/m.test(read('robots.txt')),
    'robots.txt thiếu dòng "Sitemap: https://<host>/sitemap-index.xml".',
  );
}
assert(exists('sitemap-index.xml'), 'sitemap-index.xml không tồn tại.');
assert(exists('sitemap-0.xml'), 'sitemap-0.xml không tồn tại.');
const sitemap0 = exists('sitemap-0.xml') ? read('sitemap-0.xml') : '';
assert(!sitemap0.includes('catalog.json'), 'sitemap-0.xml chứa catalog.json (phải bị loại).');

const catalog = exists('catalog.json') ? JSON.parse(read('catalog.json')) : null;

if (mode === 'empty') {
  assert(exists('catalog.json'), 'catalog.json không tồn tại.');
  if (catalog) {
    assert(Array.isArray(catalog.products) && catalog.products.length === 0, 'catalog.products phải là [] khi rỗng.');
    assert(
      Array.isArray(catalog.categories) && catalog.categories.length === 0,
      'catalog.categories phải là [] khi rỗng.',
    );
  }
  const sanPhamDir = path.join(root, 'san-pham');
  assert(
    !fs.existsSync(sanPhamDir) || fs.readdirSync(sanPhamDir).length === 0,
    'san-pham/ phải không tồn tại hoặc rỗng khi catalog rỗng.',
  );
  assert(sitemap0.includes('https://shop.example.test/'), 'sitemap-0.xml thiếu URL gốc https://shop.example.test/.');
} else {
  // seeded
  assert(exists('catalog.json'), 'catalog.json không tồn tại.');
  const page = (slug) => path.posix.join('san-pham', slug, 'index.html');
  assert(exists(page('ao-thun')), 'san-pham/ao-thun/index.html không tồn tại.');
  assert(exists(page('mu-luoi-trai')), 'san-pham/mu-luoi-trai/index.html không tồn tại.');
  assert(!exists('san-pham/san-pham-an'), 'san-pham/san-pham-an phải bị loại (hidden).');

  if (exists(page('ao-thun'))) {
    const html = read(page('ao-thun'));
    assert(html.includes('Áo thun cotton'), 'trang ao-thun thiếu tên "Áo thun cotton".');
    let idx = -1;
    for (const attr of ['width="840"', 'height="840"', 'fetchpriority="high"', 'decoding="async"']) {
      const at = html.indexOf(attr, idx + 1);
      assert(at !== -1, `trang ao-thun thiếu ${attr} (theo thứ tự).`);
      if (at !== -1) idx = at;
    }
  }

  const indexHtml = read('index.html');
  let idx = -1;
  for (const attr of ['width="400"', 'height="400"', 'loading="lazy"', 'decoding="async"']) {
    const at = indexHtml.indexOf(attr, idx + 1);
    assert(at !== -1, `index.html thiếu ${attr} (theo thứ tự).`);
    if (at !== -1) idx = at;
  }

  if (catalog) {
    const ao = catalog.products.find((p) => p.slug === 'ao-thun');
    const mu = catalog.products.find((p) => p.slug === 'mu-luoi-trai');
    assert(ao !== undefined, 'catalog.json thiếu ao-thun.');
    assert(mu !== undefined, 'catalog.json thiếu mu-luoi-trai.');
    assert(!catalog.products.some((p) => p.slug === 'san-pham-an'), 'catalog.json chứa sản phẩm hidden san-pham-an.');
    if (ao) {
      assert(ao.displayMinPrice === 140000, `ao-thun displayMinPrice = ${ao.displayMinPrice}, mong đợi 140000.`);
      assert(ao.maxDiscountPct === 30, `ao-thun maxDiscountPct = ${ao.maxDiscountPct}, mong đợi 30.`);
      assert(ao.effectiveOutOfStock === false, 'ao-thun effectiveOutOfStock phải là false.');
      assert(
        ao.coverUrl === 'https://media.example.test/products/seed-ao-1.jpg',
        `ao-thun coverUrl = ${ao.coverUrl}, sai.`,
      );
    }
    if (mu) {
      assert(mu.displayMinPrice === 90000, `mu-luoi-trai displayMinPrice = ${mu.displayMinPrice}, mong đợi 90000.`);
      assert(mu.effectiveOutOfStock === true, 'mu-luoi-trai effectiveOutOfStock phải là true.');
      assert(mu.maxDiscountPct === 0, `mu-luoi-trai maxDiscountPct = ${mu.maxDiscountPct}, mong đợi 0.`);
    }
  }

  assert(
    sitemap0.includes('https://shop.example.test/san-pham/ao-thun/'),
    'sitemap-0.xml thiếu https://shop.example.test/san-pham/ao-thun/.',
  );
}

if (failures.length > 0) {
  for (const f of failures) process.stderr.write(`ASSERT FAIL: ${f}\n`);
  process.exit(1);
}
process.stdout.write(`ci-assert OK: ${mode}\n`);
