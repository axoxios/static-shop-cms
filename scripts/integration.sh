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

# shellcheck source=lib/integration-files.sh
source "$ROOT/scripts/lib/integration-files.sh"

# --- bảo vệ cấu hình local ---
CONFIG_FILES=("$WORKER/wrangler.toml" "$WORKER/.dev.vars" "$STORE/.env")
integration_backup_files

WRANGLER_PID=""
kill_tree() {
  local pid="$1" winpid child
  [ -n "$pid" ] || return 0
  kill -0 "$pid" 2>/dev/null || return 0
  case "$(uname -s)" in
    MINGW* | MSYS* | CYGWIN*)
      # Git Bash: $! là PID của MSYS, taskkill cần WINPID (cột 4 của ps).
      winpid="$(ps -p "$pid" 2>/dev/null | awk 'NR==2 {print $4}')"
      if [ -n "$winpid" ]; then
        taskkill //T //F //PID "$winpid" > /dev/null 2>&1 || true
      fi
      ;;
    *)
      for child in $(pgrep -P "$pid" 2>/dev/null || true); do
        kill_tree "$child"
      done
      kill "$pid" 2>/dev/null || true
      ;;
  esac
}

cleanup() {
  local status=$?
  # npx → node → workerd: phải kill cả cây, nếu không workerd giữ port 8787.
  kill_tree "$WRANGLER_PID"
  if [ "$status" -ne 0 ] && [ -f "$LOG" ]; then
    # Giữ log để CI (bước if: failure) và người chạy đọc được nguyên nhân.
    echo "integration FAIL: log wrangler còn tại $LOG (lỗi fail-closed build: $FAIL_LOG)" >&2
  else
    rm -f "$LOG" "$FAIL_LOG"
  fi
  integration_restore_files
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
# Gọi thẳng wrangler.js (không qua npx) để $! là node của wrangler, kill cả cây dễ hơn.
node "$WORKER/node_modules/wrangler/bin/wrangler.js" dev --local --port 8787 > "$LOG" 2>&1 &
WRANGLER_PID=$!
READY=0
for i in $(seq 1 60); do
  if ! kill -0 "$WRANGLER_PID" 2>/dev/null; then
    break
  fi
  if curl -sf http://127.0.0.1:8787/api/health > /dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 1
done
if [ "$READY" -ne 1 ]; then
  cat "$LOG"
  echo "integration FAIL: wrangler dev không sẵn sàng sau 60s (port 8787 có thể đang bị chiếm)" >&2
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