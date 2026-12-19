// Helpers cho scripts/release.mjs (tách để test được trên mọi nền tảng).
import fs from 'node:fs';
import path from 'node:path';

/**
 * Tìm npm-cli.js để gọi npm bằng node (tránh vấn đề npm.cmd không spawn được
 * trên Windows khi shell:false, và shell:true làm hỏng commit message).
 *
 * Thứ tự: npm_execpath (npm tự set khi chạy qua `npm run ...`) → các layout phổ biến
 * (Windows: cạnh node.exe; Linux/macOS system + nvm + volta).
 * Trả về null nếu không tìm thấy — nơi gọi tự quyết định báo lỗi.
 */
export function resolveNpmCli({ env = process.env, execPath = process.execPath } = {}) {
  const candidates = [];
  if (env.npm_execpath) {
    candidates.push(env.npm_execpath);
  }
  const nodeDir = path.dirname(execPath);
  // Windows: <node>/node_modules/npm/bin/npm-cli.js
  candidates.push(path.join(nodeDir, 'node_modules', 'npm', 'bin', 'npm-cli.js'));
  // Linux/macOS system: /usr/lib/node_modules/npm/bin/npm-cli.js
  candidates.push(path.resolve(nodeDir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'));
  // nvm/volta: <prefix>/lib/node_modules/npm/bin/npm-cli.js (execPath = <prefix>/bin/node)
  candidates.push(path.resolve(nodeDir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'));

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // bỏ qua candidate lỗi
    }
  }
  return null;
}
