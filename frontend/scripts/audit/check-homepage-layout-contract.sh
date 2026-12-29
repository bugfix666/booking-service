#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
APP="$ROOT/src/App.tsx"
LAYOUT_CSS="$ROOT/src/styles/layout.css"
HOME_CSS="$ROOT/src/styles/home.css"

for selector in '.home-root' '.home-route-frame' '.header-login'; do
  grep -Fq "$selector" "$LAYOUT_CSS" || { printf 'FAIL: missing application-layout selector %s.\n' "$selector" >&2; exit 1; }
done
for selector in '.hero-section' '.benefits-section' '.cta-strip'; do
  grep -Fq "$selector" "$HOME_CSS" || { printf 'FAIL: missing home-page selector %s.\n' "$selector" >&2; exit 1; }
done

grep -Fq "isHome ? ' home-root'" "$APP" || { printf 'FAIL: home route must receive its root class.\n' >&2; exit 1; }
grep -Fq "!isHome && !isFullScreenRoute && !isPublicCalendar && !isWorkspace" "$APP" || {
  printf 'FAIL: the landing page must not render the secondary footer.\n' >&2
  exit 1
}

grep -Fq '.home-root {' "$LAYOUT_CSS" && grep -Fq '@apply min-h-screen overflow-x-hidden;' "$LAYOUT_CSS" || {
  printf 'FAIL: home root must use a natural-height Tailwind layout.\n' >&2
  exit 1
}
grep -Fq '.benefit-grid {' "$HOME_CSS" && grep -Fq '@apply grid grid-cols-3 gap-4;' "$HOME_CSS" || {
  printf 'FAIL: home benefits must retain their responsive grid layout.\n' >&2
  exit 1
}

printf 'PASS: home page styles are owned by home.css and shared route geometry by layout.css.\n'
