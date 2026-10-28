#!/usr/bin/env bash
set -Eeuo pipefail

# Run only from the Owner-controlled SSH terminal as root. This script never
# prints or stores the password/hash in shell history, logs, or chat.
umask 077

if [[ ${EUID} -ne 0 ]]; then
  echo "请以 root 身份运行此脚本。" >&2
  exit 1
fi

env_file=/etc/travelwise/production.env
service=travelwise.service
backup_root=/var/backups/travelwise/auth-recovery
stamp=$(date -u +%Y%m%dT%H%M%SZ)
backup_env="$backup_root/production.env.$stamp"
backup_current="$backup_root/current.$stamp"
tmp=""
pw1=""
pw2=""
new_hash=""

cleanup() {
  [[ -z "$tmp" ]] || rm -f -- "$tmp"
  unset pw1 pw2 new_hash
}
trap cleanup EXIT

[[ -f "$env_file" ]] || { echo "找不到 $env_file。" >&2; exit 2; }
install -d -o root -g root -m 700 "$backup_root"
install -o root -g root -m 600 "$env_file" "$backup_env"
readlink -f /srv/travelwise/current > "$backup_current"
chown root:root "$backup_current"
chmod 600 "$backup_current"

configured_email=$(awk -F= '$1 == "ADMIN_EMAIL" { print substr($0, index($0, "=") + 1); exit }' "$env_file")
current_hash=$(awk -F= '$1 == "ADMIN_PASSWORD_HASH" { print substr($0, index($0, "=") + 1); exit }' "$env_file")
[[ -n "$configured_email" ]] || { echo "生产 ADMIN_EMAIL 未配置，停止。" >&2; exit 3; }
case "$current_hash" in
  '$2a$12$'*|'$2b$12$'*|'$2y$12$'*) ;;
  *) echo "现有密码哈希不是兼容的 bcrypt 12 rounds 格式，停止。" >&2; exit 4 ;;
esac

command -v python3 >/dev/null || { echo "需要 python3。" >&2; exit 5; }
python3 -c 'import bcrypt' >/dev/null 2>&1 || { echo "需要 Python bcrypt 模块；未修改配置。" >&2; exit 6; }

printf '管理员登录标识：%s\n' "$configured_email" >/dev/tty
IFS= read -r -s -p '新密码（至少12字符，UTF-8不超过72字节）： ' pw1 </dev/tty
printf '\n' >/dev/tty
IFS= read -r -s -p '再次输入新密码： ' pw2 </dev/tty
printf '\n' >/dev/tty

[[ "$pw1" == "$pw2" ]] || { echo "两次密码不一致，未修改配置。" >&2; exit 7; }
[[ ${#pw1} -ge 12 ]] || { echo "密码少于12字符，未修改配置。" >&2; exit 8; }
if ! printf '%s' "$pw1" | python3 -c 'import sys; value = sys.stdin.buffer.read(); raise SystemExit(0 if len(value) <= 72 else 1)'; then
  echo "密码超过72个UTF-8字节，未修改配置。" >&2
  exit 9
fi

# bcrypt 12 rounds, compatible with bcryptjs.compare in src/auth.ts.
new_hash=$(printf '%s' "$pw1" | python3 -c 'import sys, bcrypt; value = sys.stdin.buffer.read(); print(bcrypt.hashpw(value, bcrypt.gensalt(rounds=12)).decode("ascii"))')
case "$new_hash" in
  '$2b$12$'* ) ;;
  *) echo "生成的哈希不是 bcrypt 12 rounds 格式，未修改配置。" >&2; exit 10 ;;
esac
unset pw1 pw2

tmp=$(mktemp "${env_file}.tmp.XXXXXX")
chown root:root "$tmp"
chmod 600 "$tmp"
exec 3<<<"$new_hash"
python3 - "$env_file" "$tmp" <<'PY'
import os
import sys

source, target = sys.argv[1:]
with os.fdopen(3, "rb") as stream:
    replacement = stream.read().strip().decode("ascii")

with open(source, "r", encoding="utf-8", newline="") as handle:
    lines = handle.readlines()

found = False
updated = []
for line in lines:
    if line.startswith("ADMIN_PASSWORD_HASH="):
        updated.append(f"ADMIN_PASSWORD_HASH={replacement}\n")
        found = True
    else:
        updated.append(line)
if not found:
    raise SystemExit("ADMIN_PASSWORD_HASH 不存在，未修改配置。")

with open(target, "w", encoding="utf-8", newline="") as handle:
    handle.writelines(updated)
os.chown(target, 0, 0)
os.chmod(target, 0o600)
PY
exec 3<&-
unset new_hash
mv -f -- "$tmp" "$env_file"
tmp=""

echo "密码哈希已原子写入；备份：$backup_env"
printf '现在重启 %s 使配置生效？[y/N] ' "$service" >/dev/tty
IFS= read -r restart </dev/tty
if [[ "$restart" =~ ^[Yy]$ ]]; then
  if ! systemctl restart "$service"; then
    install -o root -g root -m 600 "$backup_env" "$env_file"
    systemctl restart "$service" || true
    echo "服务重启失败，已恢复备份配置：$backup_env" >&2
    exit 11
  fi
  if [[ "$(systemctl is-active "$service")" != "active" ]]; then
    install -o root -g root -m 600 "$backup_env" "$env_file"
    systemctl restart "$service" || true
    echo "服务未保持 active，已恢复备份配置：$backup_env" >&2
    exit 12
  fi
  echo "TravelWise 服务已重启并 active。"
else
  echo "已保留新哈希但尚未重启；登录验收前必须重启 $service。"
fi
