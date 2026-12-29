#!/usr/bin/env bash
set -euo pipefail

backend=$(cd "$(dirname "$0")/.." && pwd)
command -v docker >/dev/null 2>&1 || { echo 'Docker CLI is required.' >&2; exit 1; }
command -v node >/dev/null 2>&1 || { echo 'Node.js is required.' >&2; exit 1; }

check_case() {
  local expected=$1
  shift
  env -u AUTH_OTP_CODE APP_KEY=test POSTGRES_PASSWORD=test APP_DB_PASSWORD=test MIGRATOR_DB_PASSWORD=test "$@" \
    docker compose --env-file /dev/null --project-name booking-otp-config-test \
      --file "$backend/docker-compose.yml" --profile tools config --format json |
    EXPECTED_OTP="$expected" node -e '
      let input = "";
      process.stdin.setEncoding("utf8");
      process.stdin.on("data", chunk => input += chunk);
      process.stdin.on("end", () => {
        const services = JSON.parse(input).services;
        for (const name of ["app", "dependencies", "migrator"]) {
          if (services[name].environment.AUTH_OTP_CODE !== process.env.EXPECTED_OTP) {
            console.error(`Unexpected OTP configuration for ${name}.`);
            process.exitCode = 1;
          }
        }
      });
    '
}

check_case 0000
check_case 0000 AUTH_OTP_CODE=
check_case 4826 AUTH_OTP_CODE=4826
echo 'PASS: local OTP defaults to 0000 and preserves an explicitly configured code.'
