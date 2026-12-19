#!/usr/bin/env bash
# Test cho scripts/lib/integration-files.sh: file cấu hình local của developer
# phải được khôi phục nguyên vẹn sau khi integration.sh chạy xong (kể cả khi lỗi).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# shellcheck source=../lib/integration-files.sh
source "$ROOT/scripts/lib/integration-files.sh"

fail() {
  echo "FAIL: $1" >&2
  exit 1
}

# --- Case 1: file có sẵn phải được khôi phục nguyên nội dung; file mới phải bị xóa ---
mkdir -p "$TMP/worker" "$TMP/storefront"
printf 'db="real"\n' > "$TMP/worker/wrangler.toml"
printf 'TOTP_SECRETS=real\n' > "$TMP/worker/.dev.vars"

CONFIG_FILES=("$TMP/worker/wrangler.toml" "$TMP/worker/.dev.vars" "$TMP/storefront/.env")
integration_backup_files

# Giả lập integration.sh ghi đè cấu hình.
printf 'db="integration"\n' > "$TMP/worker/wrangler.toml"
printf 'TOTP_SECRETS=integration\n' > "$TMP/worker/.dev.vars"
printf 'WORKER_API_URL=http://127.0.0.1:8787\n' > "$TMP/storefront/.env"

integration_restore_files

grep -qx 'db="real"' "$TMP/worker/wrangler.toml" || fail "worker/wrangler.toml không được khôi phục"
grep -qx 'TOTP_SECRETS=real' "$TMP/worker/.dev.vars" || fail "worker/.dev.vars không được khôi phục"
[ ! -e "$TMP/storefront/.env" ] || fail "storefront/.env (trước đó không có) phải bị xóa"
[ ! -e "$TMP/worker/wrangler.toml.integration-bak" ] || fail "còn sót file .integration-bak"

# --- Case 2: không có file nào từ trước → tất cả file script tạo ra bị xóa ---
rm -rf "$TMP/worker" "$TMP/storefront"
mkdir -p "$TMP/worker" "$TMP/storefront"
CONFIG_FILES=("$TMP/worker/wrangler.toml" "$TMP/worker/.dev.vars" "$TMP/storefront/.env")
integration_backup_files
printf 'x\n' > "$TMP/worker/wrangler.toml"
printf 'y\n' > "$TMP/worker/.dev.vars"
printf 'z\n' > "$TMP/storefront/.env"
integration_restore_files
[ ! -e "$TMP/worker/wrangler.toml" ] || fail "worker/wrangler.toml phải bị xóa khi trước đó không tồn tại"
[ ! -e "$TMP/worker/.dev.vars" ] || fail "worker/.dev.vars phải bị xóa khi trước đó không tồn tại"
[ ! -e "$TMP/storefront/.env" ] || fail "storefront/.env phải bị xóa khi trước đó không tồn tại"

echo "integration-files test OK"
