#!/usr/bin/env bash
set -euo pipefail

command -v docker >/dev/null 2>&1 || { echo 'Docker CLI not found. Install Docker Engine or Docker Desktop with WSL integration.' >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo 'Docker Compose v2 is required.' >&2; exit 1; }
docker compose up --help | grep -- '--wait-timeout' >/dev/null || { echo 'Docker Compose must support up --wait-timeout.' >&2; exit 1; }
engine_os=$(docker info --format '{{.OSType}}' 2>/dev/null) || { echo 'Docker daemon is unreachable. Start Docker and check your permissions.' >&2; exit 1; }
[[ "$engine_os" == linux ]] || { echo 'Linux containers are required.' >&2; exit 1; }
for tool in bash make openssl curl grep sed awk mktemp tr nohup ps tail sleep id; do
  command -v "$tool" >/dev/null 2>&1 || { printf 'Missing host tool: %s. Install it inside Linux/WSL.\n' "$tool" >&2; exit 1; }
done
echo 'Docker, Compose, Linux daemon and host tools verified.'
