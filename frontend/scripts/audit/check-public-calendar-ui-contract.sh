#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
STYLES="$ROOT/src/styles"
THEME_CSS="$STYLES/theme.css"
CALENDAR_CSS="$STYLES/calendar.css"
OVERLAYS_CSS="$STYLES/overlays.css"
BOARD="$ROOT/src/components/calendar/CalendarDateTimeBoard.tsx"
PAGE="$ROOT/src/pages/CalendarPage.tsx"
LOADING="$ROOT/src/components/shared/LoadingState.tsx"

require() {
  local description="$1" pattern="$2" file="$3"
  grep -Eq -- "$pattern" "$file" || { printf 'FAIL: %s\n' "$description" >&2; exit 1; }
}

require 'availability must be announced accessibly' 'свободных временных интервалов' "$BOARD"
if grep -Eq 'calendar-date-option[^<]*<i|<i[^>]*calendar-date' "$BOARD"; then
  printf 'FAIL: date tiles must not render an unexplained availability badge.\n' >&2
  exit 1
fi
require 'calendar time heading selector must exist in the calendar module' '^  \.calendar-time-heading \{' "$CALENDAR_CSS"
require 'one-day date motion class must remain wired' 'calendar-date-step-\$\{datePageMotion\}' "$BOARD"
require 'date viewport must remain present' 'calendar-date-viewport' "$BOARD"
require 'date strip data must be passed to the board' 'dateStripDates={dateStripDates}' "$PAGE"
require 'date motion completion must be handled' 'onAnimationEnd=' "$BOARD"
require 'date strip uses the eight-column animated Tailwind layout' 'grid-cols-8 animate-date-step-next' "$CALENDAR_CSS"
require 'previous-date motion uses the Tailwind animation token' 'grid-cols-8 animate-date-step-previous' "$CALENDAR_CSS"
require 'next-date animation token must exist in theme.css' '^  --animate-date-step-next:' "$THEME_CSS"
require 'previous-date animation token must exist in theme.css' '^  --animate-date-step-previous:' "$THEME_CSS"
require 'reduced-motion animation tokens must exist in theme.css' '^  --animate-date-step-(next|previous)-reduced:' "$THEME_CSS"
require 'date keyframes must remain defined in theme.css' '@keyframes date-step-next|@keyframes date-step-previous' "$THEME_CSS"
require 'date page bounds must advance one item at a time' 'slotsByDate.length - DATE_PAGE_SIZE \+ 1' "$PAGE"
require 'date page slice must use the configured page size' 'slotsByDate.slice\(datePage, datePage \+ DATE_PAGE_SIZE\)' "$PAGE"
require 'next-date control must have an accessible label' 'aria-label="Следующие даты"' "$BOARD"
require 'previous-date control must have an accessible label' 'aria-label="Предыдущие даты"' "$BOARD"
require 'date page direction must be derived from the current page' 'setDatePageMotion\(page > datePage' "$PAGE"
if grep -Eq 'slotPageMotion|calendar-swipe-\$\{slotPageMotion\}' "$BOARD" "$PAGE"; then
  printf 'FAIL: time-slot directional animations are forbidden.\n' >&2
  exit 1
fi
require 'loading shell must use the real calendar header component' 'CalendarHeader' "$LOADING"
require 'loading shell must use the real date/time board component' 'CalendarDateTimeBoard' "$LOADING"
require 'loading shell must use the real booking panel component' 'BookingFormPanel' "$LOADING"
require 'calendar skeleton requires a data-shaped calendar model' 'shape: CalendarLoadingShape' "$LOADING"
require 'calendar skeleton receives exact date strings from the loaded calendar' 'dates: string\[\]' "$ROOT/src/components/calendar/CalendarDateTimeBoard.tsx"
require 'real calendar header must support skeleton content' 'skeletonShape' "$ROOT/src/components/calendar/CalendarHeader.tsx"
require 'real date/time board must support skeleton data' 'skeleton: CalendarBoardSkeletonShape' "$BOARD"
require 'calendar skeleton must preserve the same booking layout as the live page' 'calendar-booking-layout' "$PAGE"
require 'skeleton slot count must match rendered slots' 'slotCount: visibleSlots.length' "$PAGE"
require 'skeleton date count must match the actual visible date page' 'dates: visibleDates.map' "$PAGE"
require 'initial API wait uses a neutral loading shell, not guessed calendar geometry' 'calendar-initial-loading' "$PAGE"
require 'calendar skeleton is rendered only after API data is available' 'calendarShape={calendarLoadingShape}' "$PAGE"
require 'skeleton selection must match the selected date in the live calendar' 'const active = selectedDate === date' "$BOARD"
if grep -Eq 'calendar-page\.is-loading|fixed inset-0 -z-10|aria-hidden=\{!pageReady\}' "$PAGE" "$CALENDAR_CSS"; then
  printf 'FAIL: skeleton and live calendar must not be rendered as separate overlaid page roots.\n' >&2
  exit 1
fi
require 'tablet booking aside is hidden until the booking drawer opens' '^  \.booking-aside \{' "$ROOT/src/styles/responsive.css"
require 'tablet booking drawer is positioned as a bottom sheet' 'fixed inset-0 z-40 flex items-end justify-center' "$ROOT/src/styles/responsive.css"
require 'tablet booking action dock is visible below 900px' 'fixed inset-x-0 bottom-0 z-30' "$ROOT/src/styles/responsive.css"
require 'public calendar scroll reserves space for the mobile action dock' 'scroll-pb-24' "$ROOT/src/styles/responsive.css"
require 'slot pager must align to the time heading without a top offset' '@apply inline-flex shrink-0 items-center gap-2;' "$CALENDAR_CSS"
require 'calendar skeleton styles must reuse the live date tile dimensions' '\.calendar-page-skeleton \.calendar-date-option\.is-skeleton' "$CALENDAR_CSS"
require 'calendar skeleton styles must reuse the live time slot dimensions' '\.calendar-page-skeleton \.calendar-slot\.is-skeleton' "$CALENDAR_CSS"
require 'time and capacity must be stacked within each slot' 'flex min-h-14 min-w-0 flex-col items-center justify-center' "$CALENDAR_CSS"
require 'very narrow phones use compact date spacing' 'max-width: 360px' "$ROOT/src/styles/responsive.css"
require 'very narrow phone date tiles retain compact but readable dimensions' 'min-h-12 gap-0.5 px-0 py-1 text-\[11px\]' "$ROOT/src/styles/responsive.css"
require 'initial load state machine must distinguish loading, ready, and error' "status: 'loading'" "$PAGE"
require 'ready state must remain explicit' "status: 'ready'" "$PAGE"
require 'error state must remain explicit' "status: 'error'" "$PAGE"
require 'calendar readiness must wait for web fonts' 'await document\.fonts\.ready' "$PAGE"
require 'calendar readiness must be state-driven and free of inline style mutation' 'setPreparedSlug\(slug\)' "$PAGE"
require 'time picker body lock selector must be owned by overlays.css' 'body\.time-picker-open \{' "$OVERLAYS_CSS"
require 'time picker body lock must use @apply overflow-hidden' '@apply overflow-hidden;' "$OVERLAYS_CSS"

printf 'PASS: calendar accessibility, date navigation, loading state, and feature-owned Tailwind styles are valid.\n'
