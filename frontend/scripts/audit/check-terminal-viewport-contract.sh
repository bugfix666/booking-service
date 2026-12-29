#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ADMIN_CSS="$ROOT/src/styles/admin.css"
PICKER_CSS="$ROOT/src/styles/overlays.css"
PICKER="$ROOT/src/components/TimePicker.tsx"
EDITOR="$ROOT/src/components/admin/ScheduleEditor.tsx"
DASHBOARD="$ROOT/src/pages/AdminDashboard.tsx"

for selector in \
  '.terminal-dashboard--schedule' \
  '.terminal-intro--schedule' \
  '.terminal-workspace--schedule' \
  '.terminal-days-section' \
  '.terminal-time-section' \
  '.terminal-feedback-slot' \
  '.terminal-save-button' \
  '.terminal-aside'; do
  grep -Fq "$selector" "$ADMIN_CSS" || { printf 'FAIL: missing schedule selector %s in admin.css.\n' "$selector" >&2; exit 1; }
done

grep -Fq 'terminal-dashboard--schedule' "$DASHBOARD" || { printf 'FAIL: schedule dashboard class is missing.\n' >&2; exit 1; }
grep -Fq 'terminal-days-section' "$EDITOR" || { printf 'FAIL: schedule day section class is missing.\n' >&2; exit 1; }
grep -Fq 'terminal-time-section' "$EDITOR" || { printf 'FAIL: schedule time section class is missing.\n' >&2; exit 1; }
grep -Fq 'terminal-feedback-slot' "$EDITOR" || { printf 'FAIL: schedule feedback placeholder is missing.\n' >&2; exit 1; }
grep -Fq 'createPortal' "$PICKER" || { printf 'FAIL: time picker must stay portalled.\n' >&2; exit 1; }
grep -Fq 'time-picker-steppers' "$PICKER" || { printf 'FAIL: simplified time picker stepper is missing.\n' >&2; exit 1; }
grep -Fq 'time-picker-stepper-controls' "$PICKER" || { printf 'FAIL: time picker stepper controls are missing.\n' >&2; exit 1; }
grep -Fq 'inputMode="numeric"' "$PICKER" || { printf 'FAIL: time picker inputs must remain numeric.\n' >&2; exit 1; }

grep -Fq '.time-picker-dialog {' "$PICKER_CSS" || { printf 'FAIL: time picker dialog styles must be owned by overlays.css.\n' >&2; exit 1; }
if grep -Eq 'time-picker-hours|time-picker-minutes|time-picker-minute-adjust' "$PICKER"; then
  printf 'FAIL: dense legacy time-picker controls must not return.\n' >&2
  exit 1
fi
if grep -Eq 'document\.body\.style|\.style\.' "$PICKER"; then
  printf 'FAIL: time picker must not manipulate inline styles.\n' >&2
  exit 1
fi

printf 'PASS: schedule styles are owned by admin.css, modal styles by overlays.css, and the time picker remains accessible.\n'
