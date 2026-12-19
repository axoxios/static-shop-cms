// Verify a release tag is consistent: tag format, 3 package.json versions, CHANGELOG heading.
// Usage: node scripts/release-check.mjs [tag]   (tag defaults to GITHUB_REF_NAME)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tag = process.argv[2] || process.env.GITHUB_REF_NAME || '';
const errors = [];

if (!/^v\d+\.\d+\.\d+$/.test(tag)) {
  errors.push(`Tag "${tag}" không khớp mẫu vX.Y.Z.`);
} else {
  const version = tag.slice(1);
  for (const rel of ['worker/package.json', 'storefront/package.json', 'scripts/package.json']) {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
    if (pkg.version !== version) {
      errors.push(`${rel} có version "${pkg.version}" ≠ "${version}" (tag ${tag}).`);
    }
  }
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  if (!new RegExp(`^## \\[${version.replace(/\./g, '\\.')}\\] - \\d{4}-\\d{2}-\\d{2}$`, 'm').test(changelog)) {
    errors.push(`CHANGELOG.md thiếu heading "## [${version}] - YYYY-MM-DD".`);
  }
}

if (errors.length > 0) {
  for (const e of errors) process.stderr.write(`Lỗi: ${e}\n`);
  process.exit(1);
}
process.stdout.write(`release-check OK: ${tag}\n`);
