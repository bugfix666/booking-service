#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
source "$SCRIPT_DIR/../lib/check-helpers.sh"

ROUTES="$ROOT/backend/routes/api.php"
CLIENT="$ROOT/frontend/src/api/client.ts"
VITE="$ROOT/frontend/vite.config.ts"
START="$ROOT/frontend/scripts/dev/start-local-background.sh"
STOP="$ROOT/frontend/scripts/dev/stop-local-background.sh"

check_require_match 'Laravel must register admin registration, admin login and client login under the API auth prefix' "prefix\('auth'\).*Route::post\('admin/register'.*Route::post\('admin/login'.*Route::post\('client/login'" "$ROUTES" multiline
check_require_match 'frontend admin login must use the matching auth route' "'/auth/admin/login'" "$CLIENT" fixed
check_require_match 'Vite must proxy API requests to the configured backend target' "'/api': \{ target, changeOrigin: true \}" "$VITE"
check_require_match 'Vite startup must derive the backend target from backend APP_PORT' 'backend_url="http://127\.0\.0\.1:\$\{app_port\}"' "$START"
check_require_match 'Vite startup must verify all three authentication routes on backend and proxy' 'auth_routes_are_registered.*auth/admin/register.*auth/admin/login.*auth/client/login' "$START" multiline
check_require_match 'Vite proxy verification must use the same authentication route contract' 'vite_api_is_proxied\(\).*auth_routes_are_registered' "$START" multiline
check_require_match 'Vite must restart when its recorded backend proxy target changes' 'old_target.*target_file.*backend_url' "$START" multiline
check_require_match 'Vite target metadata must be cleaned up on stop' 'rm -f "\$pid_file" "\$target_file"' "$STOP"

printf 'PASS: admin registration, admin login, client login, Vite proxy, and stale-target recovery contracts are valid.\n'
