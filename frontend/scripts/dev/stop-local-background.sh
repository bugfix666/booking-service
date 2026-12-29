#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")/../../.." && pwd)
pid_file="$root/.local-runtime/vite.pid"
target_file="$root/.local-runtime/vite-api-target"
[[ -f "$pid_file" ]] || { rm -f "$target_file"; echo 'Project Vite process is not recorded as running.'; exit 0; }
pid=$(cat "$pid_file" 2>/dev/null || true)
if [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then
  command_line=$(ps -p "$pid" -o args= 2>/dev/null || true)
  if [[ "$command_line" != *"$root/frontend/node_modules/vite/bin/vite.js"* ]]; then
    echo 'Recorded PID does not belong to this project Vite process; refusing to terminate it.' >&2
    exit 1
  fi
  kill "$pid" 2>/dev/null || true
  for _ in $(seq 1 10); do
    kill -0 "$pid" 2>/dev/null || break
    sleep 1
  done
fi
rm -f "$pid_file" "$target_file"
echo 'Project Vite process stopped.'
