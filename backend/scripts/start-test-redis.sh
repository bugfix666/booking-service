#!/usr/bin/env sh
set -eu

# Each disposable test container owns its own in-memory Redis instance.
redis-server --bind 127.0.0.1 --port 6379 --save '' --appendonly no --daemonize yes --dir /tmp --logfile /tmp/booking-test-redis.log
exec "$@"
