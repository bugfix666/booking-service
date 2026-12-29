#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NODE_VERSION_FILE="$ROOT/.nvmrc"

if [[ ! -s "$NODE_VERSION_FILE" ]]; then
  echo 'ERROR: .nvmrc is missing; the frontend Node.js version is not pinned.' >&2
  exit 1
fi

EXPECTED_NODE_VERSION="$(tr -d '[:space:]' < "$NODE_VERSION_FILE")"
if [[ ! "$EXPECTED_NODE_VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "ERROR: invalid Node.js version in .nvmrc: $EXPECTED_NODE_VERSION" >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js is missing. Install version ${EXPECTED_NODE_VERSION} from .nvmrc (for example: nvm install && nvm use)." >&2
  exit 1
fi

ACTUAL_NODE_VERSION="$(node -p 'process.versions.node')"
if [[ "$ACTUAL_NODE_VERSION" != "$EXPECTED_NODE_VERSION" ]]; then
  echo "ERROR: Node.js ${ACTUAL_NODE_VERSION} is installed; ${EXPECTED_NODE_VERSION} is required by .nvmrc. Run: nvm install && nvm use" >&2
  exit 1
fi
printf 'PASS: Node.js %s (host frontend)\n' "$ACTUAL_NODE_VERSION"

PACKAGE_MANAGER="$(node -e 'const p = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")); process.stdout.write(p.packageManager ?? "")' "$ROOT/frontend/package.json")"
PACKAGE_NODE_ENGINE="$(node -e 'const p = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")); process.stdout.write(p.engines?.node ?? "")' "$ROOT/frontend/package.json")"
if [[ "$PACKAGE_NODE_ENGINE" != "$EXPECTED_NODE_VERSION" ]]; then
  echo "ERROR: frontend/package.json engines.node is '$PACKAGE_NODE_ENGINE'; it must match .nvmrc ($EXPECTED_NODE_VERSION)." >&2
  exit 1
fi

if [[ "$PACKAGE_MANAGER" != pnpm@* ]]; then
  echo 'ERROR: frontend/package.json must pin pnpm using packageManager.' >&2
  exit 1
fi
EXPECTED_PNPM_VERSION="${PACKAGE_MANAGER#pnpm@}"
if [[ ! "$EXPECTED_PNPM_VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "ERROR: invalid pnpm packageManager value: $PACKAGE_MANAGER" >&2
  exit 1
fi

ACTUAL_PNPM_VERSION="$(bash "$ROOT/scripts/pnpm.sh" --version)"
if [[ "$ACTUAL_PNPM_VERSION" != "$EXPECTED_PNPM_VERSION" ]]; then
  echo "ERROR: pnpm ${ACTUAL_PNPM_VERSION:-unknown} is active; ${EXPECTED_PNPM_VERSION} is required by frontend/package.json." >&2
  exit 1
fi
printf 'PASS: pnpm %s (pinned by frontend/package.json)\n' "$ACTUAL_PNPM_VERSION"
