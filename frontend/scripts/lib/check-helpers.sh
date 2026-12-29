#!/usr/bin/env bash
# Shared, dependency-light assertions for the frontend source contracts.
# GNU grep is used instead of ripgrep so audits run on a standard Linux toolchain.

check_require_match() {
  local description="$1"
  local pattern="$2"
  local file="$3"
  local mode="${4:-regex}"
  local status

  if [[ ! -f "$file" ]]; then
    printf 'ERROR: %s (file not found: %s)\n' "$description" "$file" >&2
    return 1
  fi

  case "$mode" in
    regex)
      if grep -Eq -- "$pattern" "$file"; then return 0; else status=$?; fi
      ;;
    fixed)
      if grep -Fq -- "$pattern" "$file"; then return 0; else status=$?; fi
      ;;
    multiline)
      if grep -zEq -- "$pattern" "$file"; then return 0; else status=$?; fi
      ;;
    *)
      printf 'ERROR: unsupported match mode "%s" for %s\n' "$mode" "$description" >&2
      return 2
      ;;
  esac

  if (( status == 1 )); then
    printf 'FAIL: %s\n' "$description" >&2
  else
    printf 'ERROR: grep failed while checking: %s (exit %s)\n' "$description" "$status" >&2
  fi
  return 1
}

check_forbid_match() {
  local description="$1"
  local pattern="$2"
  local mode="$3"
  shift 3
  local file
  local status

  if (($# == 0)); then
    printf 'ERROR: no files supplied while checking: %s\n' "$description" >&2
    return 2
  fi

  for file in "$@"; do
    if [[ ! -f "$file" ]]; then
      printf 'ERROR: %s (file not found: %s)\n' "$description" "$file" >&2
      return 1
    fi
  done

  case "$mode" in
    regex)
      if grep -Eq -- "$pattern" "$@"; then return 1; else status=$?; fi
      ;;
    fixed)
      if grep -Fq -- "$pattern" "$@"; then return 1; else status=$?; fi
      ;;
    multiline)
      if grep -zEq -- "$pattern" "$@"; then return 1; else status=$?; fi
      ;;
    *)
      printf 'ERROR: unsupported forbid mode "%s" for %s\n' "$mode" "$description" >&2
      return 2
      ;;
  esac

  if (( status == 1 )); then return 0; fi

  printf 'ERROR: grep failed while checking: %s (exit %s)\n' "$description" "$status" >&2
  return 1
}
