// Restore drill: export a migrated+seeded local D1, import the export into an EMPTY local
// D1, and deep-compare the two. See docs/backup-restore.md.
//
// Usage: npm run restore:drill [-- --keep]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const workerDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NODE = process.execPath;
const WRANGLER_BIN = path.resolve(workerDir, 'node_modules/wrangler/bin/wrangler.js');
const DB_NAME = 'shop-cms-db';
const KEEP = process.argv.includes('--keep');

// One COUNT per table: D1 (SQLite) rejects compound SELECTs with more than 8 UNION terms.
const TABLES = [
  'categories',
  'products',
  'product_images',
  'product_specs',
  'product_variants',
  'publish_snapshots',
  'meta',
  'd1_migrations',
];
const META_SQL = 'SELECT key, value FROM meta ORDER BY key';

function runWrangler(dir, args) {
  const res = spawnSync(NODE, [WRANGLER_BIN, ...args, '--cwd', dir], { encoding: 'utf8' });
  if (res.status !== 0) {
    process.stderr.write(res.stdout || '');
    process.stderr.write(res.stderr || '');
    throw new Error(`wrangler failed: ${args.join(' ')}`);
  }
  return res.stdout;
}

function query(dir, command) {
  const stdout = runWrangler(dir, ['d1', 'execute', DB_NAME, '--local', '--json', `--command=${command}`]);
  return JSON.parse(stdout)[0].results;
}

function countTables(dir) {
  const counts = {};
  for (const table of TABLES) {
    counts[table] = query(dir, `SELECT COUNT(*) AS c FROM ${table}`)[0].c;
  }
  return counts;
}

function writeSandbox(dir) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'wrangler.toml'),
    [
      'name = "restore-drill"',
      'main = "index.js"',
      'compatibility_date = "2026-08-01"',
      '',
      '[[d1_databases]]',
      'binding = "DB"',
      'database_name = "shop-cms-db"',
      'database_id = "00000000-0000-0000-0000-000000000000"',
      '',
    ].join('\n'),
  );
  fs.writeFileSync(path.join(dir, 'index.js'), "export default { fetch() { return new Response('ok'); } };\n");
  fs.cpSync(path.join(workerDir, 'migrations'), path.join(dir, 'migrations'), { recursive: true });
}

// npm passes "--" through verbatim; treat it (and --keep) as valid.
const unknownFlag = process.argv.slice(2).find((a) => a !== '--keep' && a !== '--');
if (unknownFlag) {
  process.stderr.write(`Cờ không hợp lệ: ${unknownFlag}\nCú pháp: npm run restore:drill [-- --keep]\n`);
  process.exit(1);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'static-shop-restore-drill-'));
const dirA = path.join(tmpDir, 'A');
const dirB = path.join(tmpDir, 'B');

try {
  writeSandbox(dirA);
  writeSandbox(dirB);

  // A: migrate + seed + export (full export = schema + data + d1_migrations)
  runWrangler(dirA, ['d1', 'migrations', 'apply', DB_NAME, '--local', '-y']);
  runWrangler(dirA, ['d1', 'execute', DB_NAME, '--local', `--file=${path.join(workerDir, 'test/fixtures/seed.sql')}`]);
  const backupPath = path.join(tmpDir, 'backup.sql');
  runWrangler(dirA, ['d1', 'export', DB_NAME, '--local', `--output=${backupPath}`]);

  // B: EMPTY database — the full export recreates the schema itself, so do NOT
  // apply migrations here (importing into a migrated DB fails with
  // "UNIQUE constraint failed: d1_migrations.id").
  runWrangler(dirB, ['d1', 'execute', DB_NAME, '--local', `--file=${backupPath}`]);

  // Compare.
  const [countsA, countsB, metaA, metaB] = [
    countTables(dirA),
    countTables(dirB),
    query(dirA, META_SQL),
    query(dirB, META_SQL),
  ];
  if (JSON.stringify(countsA) !== JSON.stringify(countsB) || JSON.stringify(metaA) !== JSON.stringify(metaB)) {
    // process.exit() bỏ qua finally → dùng exitCode để trap dọn thư mục tạm vẫn chạy.
    process.exitCode = 1;
    process.stderr.write(
      `Khôi phục KHÔNG khớp.\nA counts: ${JSON.stringify(countsA)}\nB counts: ${JSON.stringify(countsB)}\nA meta: ${JSON.stringify(metaA)}\nB meta: ${JSON.stringify(metaB)}\n`,
    );
  } else {
    process.stdout.write('Diễn tập khôi phục thành công. Số dòng mỗi bảng (A = B):\n');
    for (const table of TABLES) {
      process.stdout.write(`  ${table}: ${countsA[table]}\n`);
    }
    process.stdout.write(`  meta: ${metaA.length} khóa (khớp)\n`);
  }
} finally {
  if (KEEP) {
    process.stdout.write(`Giữ lại thư mục tạm: ${tmpDir}\n`);
  } else {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
