#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -f .env ]]; then
  umask 077
  cp .env.example .env
fi

read_value() {
  sed -n "s/^$1=//p" .env | tail -n 1 | tr -d '\r'
}

set_value() {
  local key=$1 value=$2 temporary
  temporary=$(mktemp .env.XXXXXX)
  awk -v key="$key" -v value="$value" '
    BEGIN { replaced = 0 }
    index($0, key "=") == 1 {
      if (!replaced) print key "=" value
      replaced = 1
      next
    }
    { print }
    END { if (!replaced) print key "=" value }
  ' .env > "$temporary"
  chmod 600 "$temporary"
  mv "$temporary" .env
}

ensure_secret() {
  local key=$1 current
  current=$(read_value "$key")
  if [[ -z "$current" || "$current" == change_me* ]]; then
    set_value "$key" "$(openssl rand -hex 32)"
  fi
}

if [[ -z "$(read_value APP_KEY)" ]]; then
  set_value APP_KEY "base64:$(openssl rand -base64 32 | tr -d '\n')"
fi

for key in POSTGRES_PASSWORD APP_DB_PASSWORD MIGRATOR_DB_PASSWORD; do
  ensure_secret "$key"
done

host_uid=$(id -u)
host_gid=$(id -g)
[[ "$(read_value LOCAL_UID)" == "$host_uid" ]] || set_value LOCAL_UID "$host_uid"
[[ "$(read_value LOCAL_GID)" == "$host_gid" ]] || set_value LOCAL_GID "$host_gid"
[[ -n "$(read_value APP_PORT)" ]] || set_value APP_PORT 80
[[ "$(read_value APP_PORT)" != 8000 ]] || { echo 'APP_PORT 8000 is reserved.' >&2; exit 1; }
[[ -n "$(read_value APP_URL)" ]] || set_value APP_URL http://localhost:5173
[[ -n "$(read_value POSTGRES_DB)" ]] || set_value POSTGRES_DB booking
[[ -n "$(read_value APP_DB_USER)" ]] || set_value APP_DB_USER booking_app
[[ -n "$(read_value MIGRATOR_DB_USER)" ]] || set_value MIGRATOR_DB_USER booking_migrator

chmod 600 .env
mkdir -p \
  bootstrap/cache \
  storage/logs \
  .local-runtime/cli/cache \
  .local-runtime/cli/storage/framework/cache/data \
  .local-runtime/cli/storage/framework/sessions \
  .local-runtime/cli/storage/framework/testing \
  .local-runtime/cli/storage/framework/views \
  .local-runtime/cli/storage/logs \
  .local-runtime/cli/storage/app/private \
  .local-runtime/cli/storage/app/public \
  .local-runtime/tests/cache \
  .local-runtime/tests/storage/framework/cache/data \
  .local-runtime/tests/storage/framework/sessions \
  .local-runtime/tests/storage/framework/testing \
  .local-runtime/tests/storage/framework/views \
  .local-runtime/tests/storage/logs \
  .local-runtime/tests/storage/app/private \
  .local-runtime/tests/storage/app/public
