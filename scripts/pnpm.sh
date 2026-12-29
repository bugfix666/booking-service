#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PACKAGE_MANAGER="$(node -e 'const p = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")); process.stdout.write(p.packageManager ?? "")' "$ROOT/frontend/package.json")"

if [[ "$PACKAGE_MANAGER" != pnpm@* ]]; then
  echo "ERROR: frontend/package.json must pin pnpm through packageManager (for example pnpm@10.29.3)." >&2
  exit 1
fi

PNPM_VERSION="${PACKAGE_MANAGER#pnpm@}"
if [[ ! "$PNPM_VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "ERROR: unsupported pnpm packageManager value: $PACKAGE_MANAGER" >&2
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo 'ERROR: npm is required; install the Node.js version from .nvmrc.' >&2
  exit 1
fi

exec npm exec --yes --package="pnpm@${PNPM_VERSION}" -- pnpm "$@"
