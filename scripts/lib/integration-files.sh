#!/usr/bin/env bash
# Quản lý các file cấu hình local bị scripts/integration.sh tạm ghi đè.
# integration.sh `source` file này; test tương ứng: scripts/tests/integration-files.test.sh
#
# Cách dùng:
#   CONFIG_FILES=(/duong/dan/a /duong/dan/b)
#   integration_backup_files     # trước khi script tạo file mới
#   ... script tạo/ghi đè file ...
#   integration_restore_files    # khôi phục trạng thái ban đầu

CONFIG_FILES=()
BACKED_UP=()

integration_backup_files() {
  BACKED_UP=()
  local f
  for f in "${CONFIG_FILES[@]:-}"; do
    if [ -e "$f" ]; then
      mv -f "$f" "$f.integration-bak"
      BACKED_UP+=("$f")
    fi
  done
}

integration_restore_files() {
  local f was_backed_up
  # Xóa file mới tạo (trước đó không có) — PHẢI làm TRƯỚC khi khôi phục, vì sau khi
  # mv .integration-bak về chỗ cũ thì không còn dấu vết nào để phân biệt.
  for f in "${CONFIG_FILES[@]:-}"; do
    [ -n "$f" ] || continue
    was_backed_up=0
    for b in "${BACKED_UP[@]:-}"; do
      [ "$b" = "$f" ] && was_backed_up=1 && break
    done
    if [ "$was_backed_up" -eq 0 ]; then
      rm -f "$f"
    fi
  done
  # khôi phục cấu hình local
  for f in "${BACKED_UP[@]:-}"; do
    [ -n "$f" ] || continue
    mv -f "$f.integration-bak" "$f"
  done
}
