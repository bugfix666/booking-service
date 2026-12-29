#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")/../../.." && pwd)
backend_env="$root/backend/.env"
[[ -f "$backend_env" ]] || { echo 'Run make up to initialize and start the backend first.' >&2; exit 1; }
app_port=$(sed -n 's/^APP_PORT=//p' "$backend_env" | tail -n 1)
app_port=${app_port:-80}
[[ "$app_port" =~ ^[0-9]{1,5}$ && "$app_port" != 8000 ]] || { echo 'Invalid backend APP_PORT.' >&2; exit 1; }
backend_url="http://127.0.0.1:${app_port}"

http_status() {
  local url=$1
  curl --noproxy '*' -sS --max-time 20 -o /dev/null -w '%{http_code}' "$url" || true
}

auth_route_status() {
  local base_url=$1 route=$2
  curl --noproxy '*' -sS --max-time 20 -o /dev/null -w '%{http_code}' \
    -H 'Accept: application/json' \
    "$base_url/api${route}" || true
}

auth_routes_are_registered() {
  local base_url=$1 route status
  local -a routes=(
    '/auth/admin/register'
    '/auth/admin/login'
    '/auth/client/login'
  )

  for route in "${routes[@]}"; do
    status=$(auth_route_status "$base_url" "$route")
    if [[ "$status" != '405' ]]; then
      printf 'Route check failed for %s/api%s: expected HTTP 405 for GET, received %s.\n' \
        "$base_url" "$route" "$status" >&2
      return 1
    fi
  done
}

backend_health_status=$(http_status "$backend_url/up")
[[ "$backend_health_status" == '200' ]] || {
  echo "Larasuperdock backend is not healthy (HTTP ${backend_health_status}). Run make -C backend up and inspect make -C backend logs-app." >&2
  exit 1
}

if ! auth_routes_are_registered "$backend_url"; then
  echo "One or more authentication API routes are missing on the backend. Run: make -C backend artisan ARGS='route:list --path=api/auth'" >&2
  exit 1
fi

runtime="$root/.local-runtime"
mkdir -p "$runtime"
pid_file="$runtime/vite.pid"
target_file="$runtime/vite-api-target"
log_file="$runtime/vite.log"
frontend_url='http://127.0.0.1:5173'

vite_is_responding() {
  [[ "$(http_status "$frontend_url/")" == '200' ]]
}

vite_api_is_proxied() {
  auth_routes_are_registered "$frontend_url"
}

stop_recorded_vite() {
  local pid=$1
  kill "$pid" 2>/dev/null || true
  for _ in $(seq 1 20); do
    kill -0 "$pid" 2>/dev/null || break
    sleep 0.25
  done
  if kill -0 "$pid" 2>/dev/null; then
    kill -KILL "$pid" 2>/dev/null || true
  fi
}

if [[ -f "$pid_file" ]]; then
  old_pid=$(cat "$pid_file" 2>/dev/null || true)
  if [[ "$old_pid" =~ ^[0-9]+$ ]] && kill -0 "$old_pid" 2>/dev/null; then
    old_command=$(ps -p "$old_pid" -o args= 2>/dev/null || true)
    if [[ "$old_command" == *"$root/frontend/node_modules/vite/bin/vite.js"* ]]; then
      old_target=$(cat "$target_file" 2>/dev/null || true)
      if [[ "$old_target" == "$backend_url" ]] && vite_is_responding && vite_api_is_proxied; then
        echo "Vite is already running at http://localhost:5173 and proxying to ${backend_url}."
        exit 0
      fi
      echo 'Vite is running with a stale or unverified API proxy target; restarting it.'
      stop_recorded_vite "$old_pid"
    else
      echo 'The recorded Vite PID no longer belongs to this project; leaving that process untouched.'
    fi
  fi
  rm -f "$pid_file" "$target_file"
fi

if node -e 'const s=require("node:net").connect({host:"127.0.0.1",port:5173});s.on("connect",()=>{s.destroy();process.exit(0)});s.on("error",()=>process.exit(1));setTimeout(()=>process.exit(1),500)' >/dev/null 2>&1; then
  echo 'Port 5173 is already in use by another process. Stop it or change the frontend port explicitly.' >&2
  exit 1
fi

cd "$root/frontend"
export VITE_API_TARGET="$backend_url"
printf '%s\n' "$backend_url" > "$target_file"
nohup node "$root/frontend/node_modules/vite/bin/vite.js" --host 127.0.0.1 --port 5173 --strictPort >"$log_file" 2>&1 &
pid=$!
printf '%s\n' "$pid" > "$pid_file"

for _ in $(seq 1 30); do
  if vite_is_responding; then
    if vite_api_is_proxied; then
      echo "Vite is ready at http://localhost:5173; /api proxy verified against ${backend_url}."
      exit 0
    fi
    stop_recorded_vite "$pid"
    rm -f "$pid_file" "$target_file"
    echo "Vite started, but one or more authentication API routes are not proxied correctly. Inspect ${log_file}." >&2
    exit 1
  fi
  if ! kill -0 "$pid" 2>/dev/null; then
    rm -f "$pid_file" "$target_file"
    echo 'Vite failed to start. Inspect .local-runtime/vite.log.' >&2
    exit 1
  fi
  sleep 1
done

stop_recorded_vite "$pid"
rm -f "$pid_file" "$target_file"
echo 'Vite startup timed out. Inspect .local-runtime/vite.log.' >&2
exit 1
