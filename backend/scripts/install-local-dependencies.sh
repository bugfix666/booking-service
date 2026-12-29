#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
export COMPOSER_HOME="${COMPOSER_HOME:-/tmp/composer}"
export COMPOSER_NO_INTERACTION=1

if [[ ! -s composer.lock ]]; then
  echo 'ERROR: backend/composer.lock is missing. Run `make composer-lock` deliberately, then commit the generated file.' >&2
  exit 1
fi


composer install --prefer-dist --optimize-autoloader --no-interaction --no-progress
composer check-platform-reqs --no-interaction
