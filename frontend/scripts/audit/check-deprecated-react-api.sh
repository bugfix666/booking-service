#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
source "$SCRIPT_DIR/../lib/check-helpers.sh"

PATTERN='\b(FormEvent|FormEventHandler|MutableRefObject|VFC|VoidFunctionComponent|LegacyRef|SFC|StatelessComponent|findDOMNode|createFactory|UNSAFE_[A-Za-z]+|componentWillMount|componentWillReceiveProps|componentWillUpdate)\b|ReactDOM\.(render|hydrate|unmountComponentAtNode)\b|React\.PropTypes\b'

if ! command -v grep >/dev/null 2>&1; then
  printf 'ERROR: grep is required to run the deprecated React API audit.\n' >&2
  exit 2
fi

mapfile -d '' SOURCE_FILES < <(find "$ROOT/src" -type f \( -name '*.ts' -o -name '*.tsx' \) -print0)
if ((${#SOURCE_FILES[@]} == 0)); then
  printf 'ERROR: no TypeScript source files found under %s/src.\n' "$ROOT" >&2
  exit 2
fi

if grep -nHE -- "$PATTERN" "${SOURCE_FILES[@]}"; then
  printf '\nDeprecated React APIs are forbidden in frontend/src.\n' >&2
  exit 1
else
  grep_status=$?
fi

if (( grep_status != 1 )); then
  printf 'ERROR: deprecated React API audit could not complete (grep exit %s).\n' "$grep_status" >&2
  exit 2
fi

printf 'PASS: no forbidden deprecated React APIs found in %d TypeScript files.\n' "${#SOURCE_FILES[@]}"
