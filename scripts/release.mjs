#!/usr/bin/env node
/**
 * Release helper: bump versions, commit, and tag. Never pushes.
 *
 * Usage: node scripts/release.mjs <x.y.z>
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { resolveNpmCli } from './lib/release-utils.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PACKAGE_DIRS = ['worker', 'storefront', 'scripts'];
// Invoke npm through node + npm-cli.js: on Windows npm is npm.cmd, which Node >= 20
// refuses to spawn without a shell, and shell:true would mangle commit messages.
// resolveNpmCli also handles Linux/macOS/nvm layouts (see scripts/tests/release-utils.test.mjs).
const NPM_CLI = resolveNpmCli();

function fail(message) {
  console.error(`Lỗi: ${message}`);
  process.exit(1);
}

function run(cmd, args, cwd = ROOT, extra = {}) {
  return execFileSync(cmd, args, { cwd, encoding: 'utf8', shell: false, ...extra });
}

function runNpm(args, cwd) {
  if (!NPM_CLI) {
    fail('Không tìm thấy npm-cli.js của npm đang chạy (đặt npm_execpath hoặc dùng bản npm đóng gói cùng Node).');
  }
  return run(process.execPath, [NPM_CLI, ...args], cwd, {
    // npm >= 11: user-level allow-scripts (npm run chuyển nó thành npm_config_*)
    // bị chặn trong install scoped; bước này chỉ cập nhật lockfile nên an toàn khi tắt.
    env: { ...process.env, npm_config_allow_scripts: '' },
  });
}

function main() {
  const version = process.argv[2];
  if (process.argv.length !== 3 || !version || !/^\d+\.\d+\.\d+$/.test(version)) {
    fail('Cần đúng một tham số phiên bản dạng x.y.z, ví dụ: node scripts/release.mjs 0.2.0');
  }

  const branch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD']).trim();
  if (branch !== 'main') {
    fail(`Phải chạy trên nhánh main (hiện tại: ${branch}).`);
  }

  const status = run('git', ['status', '--porcelain']).trim();
  if (status) {
    fail(`Worktree chưa sạch. Hãy commit hoặc stash trước:\n${status}`);
  }

  const changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const headingRegex = new RegExp(`^## \\[${version.replace(/\./g, '\\.')}\\] - \\d{4}-\\d{2}-\\d{2}$`, 'm');
  if (!headingRegex.test(changelog)) {
    fail(`CHANGELOG.md thiếu heading "## [${version}] - YYYY-MM-DD".`);
  }

  const existingTag = run('git', ['tag', '-l', `v${version}`]).trim();
  if (existingTag) {
    fail(`Tag v${version} đã tồn tại.`);
  }

  // Nếu bất kỳ bước nào lỗi giữa chừng, trả 3 package.json về nội dung cũ để không
  // để lại worktree bẩn (lockfile có thể đã đổi — git checkout xử lý cả hai).
  try {
    for (const dir of PACKAGE_DIRS) {
      const pkgPath = path.join(ROOT, dir, 'package.json');
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      pkg.version = version;
      fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
      runNpm(
        ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'],
        path.join(ROOT, dir),
      );
    }
  } catch (error) {
    const restoreTargets = PACKAGE_DIRS.flatMap((dir) => [
      path.join(dir, 'package.json'),
      path.join(dir, 'package-lock.json'),
    ]);
    for (const rel of restoreTargets) {
      try {
        run('git', ['checkout', '--', rel]);
      } catch {
        // file có thể chưa từng được theo dõi; bỏ qua
      }
    }
    console.error(`Lỗi: không bump được version, đã khôi phục package.json/lockfile.\n${error.message}`);
    process.exit(1);
  }

  const filesToAdd = PACKAGE_DIRS.flatMap((dir) => [
    path.join(dir, 'package.json'),
    path.join(dir, 'package-lock.json'),
  ]);
  run('git', ['add', ...filesToAdd]);
  run('git', ['commit', '-m', `chore(release): v${version}`]);
  run('git', ['tag', '-a', `v${version}`, '-m', `v${version}`]);

  console.log(`Đã tạo commit và tag v${version}. Chưa push. Chạy khi sẵn sàng:`);
  console.log(`  git push origin main`);
  console.log(`  git push origin v${version}`);
}

main();
