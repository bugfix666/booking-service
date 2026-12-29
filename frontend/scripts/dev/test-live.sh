#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")/../../.." && pwd)
backend="$root/backend"
project="booking-ui-test-$(openssl rand -hex 8)"
container="${project}-server"
scratch=$(mktemp -d /tmp/booking-ui-test.XXXXXXXX)
override="$scratch/compose.yml"
printf 'networks:\n  test_network:\n    internal: false\n' > "$override"
compose=(docker compose --env-file /dev/null --project-name "$project" --file "$backend/compose.concurrency.yml" --file "$override")

cleanup() {
  local status=$?
  trap - EXIT INT TERM
  docker rm -f "$container" >/dev/null 2>&1 || true
  if ! "${compose[@]}" down --volumes --remove-orphans; then
    printf 'Failed to remove disposable test project %s.\n' "$project" >&2
    [[ $status != 0 ]] || status=1
  fi
  rm -f "$override"
  rmdir "$scratch"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

"${compose[@]}" up -d --wait --wait-timeout 180 postgres
"${compose[@]}" run -d --no-deps --name "$container" --publish '127.0.0.1::18087' \
  -e AUTH_OTP_CODE=0000 tests sh -ec \
  'mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs; php artisan migrate --force --no-interaction; php artisan serve --host 0.0.0.0 --port 18087' >/dev/null
address=$(docker port "$container" 18087/tcp | head -n 1)
[[ "$address" =~ ^127\.0\.0\.1:[0-9]+$ ]] || { echo 'Could not determine isolated backend port.' >&2; exit 1; }
backend_url="http://$address"
ready=false
for _ in $(seq 1 90); do
  if curl --noproxy '*' -fsS --max-time 2 "$backend_url/up" >/dev/null 2>&1; then ready=true; break; fi
  sleep 1
done
if [[ "$ready" != true ]]; then
  docker logs "$container" >&2
  echo 'Isolated backend did not start.' >&2
  exit 1
fi

cd "$root/frontend"
unset UI_TEST_BASE_URL
export UI_LIVE_AUTH=1 VITE_API_TARGET="$backend_url"
export UI_TEST_PORT="${UI_TEST_PORT:-$(node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')}"
bash "$root/scripts/pnpm.sh" exec playwright test tests/ui/client-auth-live.spec.ts --workers=1
