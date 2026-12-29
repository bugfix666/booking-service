#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
STYLES="$ROOT/src/styles"
APP="$ROOT/src/App.tsx"
ADMIN="$ROOT/src/pages/AdminRegister.tsx"
ADMIN_FORM="$ROOT/src/components/admin/AdminAuthForm.tsx"
CLIENT_FORM="$ROOT/src/components/client/ClientLoginView.tsx"

for selector in \
  '.auth-layout' \
  '.auth-aside' \
  '.auth-aside-feature' \
  '.auth-panel' \
  '.auth-card' \
  '.auth-help-note' \
  '.auth-tabs button.active' \
  '.phone-field' \
  '.input-with-icon input' \
  '.otp-dialog' \
  '.otp-dialog-error.is-visible'; do
  grep -R -Fq -- "$selector" "$STYLES" || { printf 'FAIL: missing auth selector %s in stylesheets.\n' "$selector" >&2; exit 1; }
done

grep -Fq "location.pathname === '/admin' || location.pathname === '/client'" "$APP" || {
  printf 'FAIL: full-screen auth route detection changed unexpectedly.\n' >&2
  exit 1
}
[[ -f "$ROOT/src/components/shared/AuthAside.tsx" ]] || {
  printf 'FAIL: shared AuthAside component is missing.\n' >&2
  exit 1
}
grep -Fq 'AuthAside variant="admin"' "$ADMIN" || {
  printf 'FAIL: administrator login/register must include the shared visual aside.\n' >&2
  exit 1
}
grep -Fq 'AuthAside variant="client"' "$CLIENT_FORM" || {
  printf 'FAIL: client login must include the shared visual aside.\n' >&2
  exit 1
}
grep -Fq 'aria-pressed={isRegister}' "$ADMIN_FORM" || {
  printf 'FAIL: administrator login/register mode switch is missing.\n' >&2
  exit 1
}
grep -Fq 'auth-admin-card' "$ADMIN_FORM" || {
  printf 'FAIL: administrator auth card must use a stable-size layout class.\n' >&2
  exit 1
}
grep -Fq '.auth-admin-card' "$STYLES/auth.css" || {
  printf 'FAIL: stable administrator auth card geometry must be owned by auth.css.\n' >&2
  exit 1
}
grep -Fq '@apply h-[min(42rem,calc(100%_-_1rem))] min-h-[39rem] max-w-[34rem]' "$STYLES/auth.css" || {
  printf 'FAIL: admin auth card must have bounded, stable desktop geometry.\n' >&2
  exit 1
}
grep -Fq '.auth-root' "$STYLES/auth.css" || {
  printf 'FAIL: auth route must own a viewport-bounded, non-scrolling shell.\n' >&2
  exit 1
}
grep -Fq '@apply flex h-full min-h-0 items-center justify-center overflow-hidden' "$STYLES/auth.css" || {
  printf 'FAIL: auth panel must fit inside the viewport without page scrolling.\n' >&2
  exit 1
}
grep -Fq 'min-h-[7rem]' "$STYLES/auth.css" || {
  printf 'FAIL: auth heading height must remain stable between modes.\n' >&2
  exit 1
}
grep -Fq '@apply flex items-start gap-3 border-b border-brand/15 py-3;' "$STYLES/auth.css" || {
  printf 'FAIL: aside features must render as informational rows, not button-like cards.\n' >&2
  exit 1
}
grep -Fq '.client-login-card .auth-card-heading' "$STYLES/responsive.css" || {
  printf 'FAIL: client login must have compact layout rules for short viewports.\n' >&2
  exit 1
}
grep -Fq '.client-login-card .auth-brand' "$STYLES/responsive.css" || {
  printf 'FAIL: client login must reclaim brand space on short viewports.\n' >&2
  exit 1
}
grep -Fq 'administrator auth card geometry stays fixed when switching login and registration' "$ROOT/tests/ui/layout.spec.ts" || {
  printf 'FAIL: auth mode-switch geometry must have a Playwright regression test.\n' >&2
  exit 1
}
if grep -Fq 'auth-layout-register' "$ADMIN" "$STYLES/auth.css"; then
  printf 'FAIL: registration mode must not change auth layout/card geometry.\n' >&2
  exit 1
fi
grep -Fq '.auth-route-frame' "$STYLES/layout.css" || {
  printf 'FAIL: auth route frame must be owned by layout.css.\n' >&2
  exit 1
}

grep -Fq 'authentication routes fit the viewport without vertical scrolling' "$ROOT/tests/ui/layout.spec.ts" || {
  printf 'FAIL: auth viewport overflow regression test is missing.\n' >&2
  exit 1
}
printf 'PASS: authentication layout, non-scrolling viewport, informational aside, fields, phone controls, and OTP feedback are covered.\n'
