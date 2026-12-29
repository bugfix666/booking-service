#!/usr/bin/env bash
set -euo pipefail

backend=$(cd "$(dirname "$0")/.." && pwd)
bash "$backend/scripts/check-local-tools.sh"
[[ -f "$backend/vendor/autoload.php" ]] || { echo 'Install backend dependencies first: make -C backend buildapp' >&2; exit 1; }
project="booking-concurrency-$(openssl rand -hex 8)"
compose=(docker compose --env-file /dev/null --project-name "$project" --file "$backend/compose.concurrency.yml")
cleanup() {
  local status=$?
  trap - EXIT INT TERM
  if ! "${compose[@]}" down --volumes --remove-orphans; then
    printf 'Cleanup failed for disposable Compose project %s.\n' "$project" >&2
    [[ $status != 0 ]] || status=1
  fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
"${compose[@]}" config --quiet
"${compose[@]}" up -d --wait --wait-timeout 180 postgres
"${compose[@]}" run --rm --no-deps -T tests
