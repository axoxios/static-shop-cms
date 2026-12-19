#!/usr/bin/env bash
# Integration: chạy worker local thật (workerd + D1 local) + storefront build thật,
# assert catalog rỗng → seeded, rồi chạy restore drill.
# Chạy được trên Ubuntu CI và Git Bash Windows. Script TẠM THỜI ghi đè
# worker/wrangler.toml, worker/.dev.vars, storefront/.env và tự khôi phục khi thoát.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STORE="$ROOT/storefront"
WORKER="$ROOT/worker"
LOG="$ROOT/wrangler-integration.log"
FAIL_LOG="$ROOT/storefront-fail.log"

# --- bảo vệ cấu hình local ---
BACKED_UP=()
for f in "$WORKER/wrangler.toml" "$WORKER/.dev.vars" "$STORE/.env"; do
  if [ -e "$f" ]; then
    mv -f "$f" "$f.integration-bak"
    BACKED_UP+=("$f")
  fi
done

WRANGLER_PID=""
cleanup() {
  if [ -n "$WRANGLER_PID" ] && kill -0 "$WRANGLER_PID" 2>/dev/null; then
    kill "$WRANGLER_PID" 2>/dev/null || true
  fi
  rm -f "$LOG" "$FAIL_LOG"
  # khôi phục cấu hình local
  for f in "${BACKED_UP[@]:-}"; do
    [ -n "$f" ] || continue
    mv -f "$f.integration-bak" "$f"
  done
  # xóa file mới tạo nếu trước đó không có
  [ -e "$WORKER/wrangler.toml" ] && [ ! -e "$WORKER/wrangler.toml.integration-bak" ] && rm -f "$WORKER/wrangler.toml" || true
  [ -e "$WORKER/.dev.vars" ] && [ ! -e "$WORKER/.dev.vars.integration-bak" ] && rm -f "$WORKER/.dev.vars" || true
  [ -e "$STORE/.env" ] && [ ! -e "$STORE/.env.integration-bak" ] && rm -f "$STORE/.env" || true
}
trap cleanup EXIT

# --- 1. Worker: cấu hình + migrate ---
cd "$WORKER"
cp wrangler.toml.example wrangler.toml
cat > .dev.vars <<'EOF'
TOTP_SECRETS=JBSWY3DPEHPK3PXP
JWT_SECRET=integration-jwt-secret-at-least-32-characters-long
BUILD_API_KEY=integration-build-key
ADMIN_ORIGIN=http://127.0.0.1:8787
R2_PUBLIC_URL=http://127.0.0.1:8787/r2-local
LOG_LEVEL=debug
EOF
rm -rf .wrangler/state
npx wrangler d1 migrations apply shop-cms-db --local -y

# --- 2. Chạy wrangler dev ---
npx wrangler dev --local --port 8787 > "$LOG" 2>&1 &
WRANGLER_PID=$!
READY=0
for i in $(seq 1 60); do
  if curl -sf http://127.0.0.1:8787/api/health > /dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 1
done
if [ "$READY" -ne 1 ]; then
  cat "$LOG"
  echo "integration FAIL: wrangler dev không sẵn sàng sau 60s" >&2
  exit 1
fi

# --- 3. Storefront build ---
export WORKER_API_URL=http://127.0.0.1:8787
export SITE_URL=https://shop.example.test
cd "$STORE"

# Fail-closed: không có BUILD_API_KEY → build phải thất bại.
rm -rf dist
set +e
env -u BUILD_API_KEY npm run build > "$FAIL_LOG" 2>&1
code=$?
set -e
if [ "$code" -eq 0 ]; then
  echo "integration FAIL: build không có BUILD_API_KEY vẫn thành công" >&2
  exit 1
fi
grep -q "Refusing to deploy an empty storefront" "$FAIL_LOG"

# Empty catalog build + assert.
export BUILD_API_KEY=integration-build-key
rm -rf dist
npm run build
node "$ROOT/scripts/ci-assert.mjs" empty "$STORE/dist"

# --- 4. Seed + seeded build + assert ---
cd "$WORKER"
npx wrangler d1 execute shop-cms-db --local --file=test/fixtures/seed.sql
cd "$STORE"
rm -rf dist
npm run build
node "$ROOT/scripts/ci-assert.mjs" seeded "$STORE/dist"

# --- 5. Restore drill ---
cd "$WORKER"
npm run restore:drill

echo "integration OK"