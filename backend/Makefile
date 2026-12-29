.DEFAULT_GOAL := help
SHELL := /bin/bash
COMPOSE := docker compose
EXEC := $(COMPOSE) exec -T app
TOOLS := $(COMPOSE) --profile tools run --rm --no-deps -T

.PHONY: help doctor env config up start stop down restart pull build buildapp migrate migrate-status ps logs logs-app logs-file logs-db shell artisan composer composer-lock lint validate-composer audit pint pint-fix test test-unit test-architecture test-concurrency runtime-init horizon-status

help: ## List backend commands
	@grep -E '^[a-zA-Z0-9_-]+:.*## ' $(MAKEFILE_LIST) | sort | awk 'BEGIN{FS=":.*## "}{printf "%-20s %s\n", $$1,$$2}'

doctor: ## Check Docker, Compose and host tools
	@bash scripts/check-local-tools.sh

env: ## Create backend/.env and required runtime directories
	@bash scripts/init-env.sh

config: env ## Validate Docker Compose configuration
	@$(COMPOSE) --profile tools config --quiet

pull: env ## Pull Larasuperdock and PostgreSQL images
	@$(COMPOSE) --profile tools pull app postgres dependencies migrator runtime-init

build buildapp: env ## Install PHP dependencies in Larasuperdock
	@$(TOOLS) dependencies

up start: doctor env ## Start PostgreSQL, run migrations and start Larasuperdock
	@$(COMPOSE) stop app
	@$(TOOLS) dependencies
	@$(TOOLS) dependencies php scripts/deploy-health-check.php --config-only
	@$(COMPOSE) up -d --wait postgres
	@$(COMPOSE) exec -T postgres sh -s < ../infra/postgres/ensure-db-roles.sh
	@$(TOOLS) migrator
	@$(TOOLS) runtime-init
	@$(COMPOSE) up -d --wait --wait-timeout 180 app
	@$(EXEC) php artisan route:clear --no-interaction
	@echo 'Backend started. Laravel route cache cleared; Larasuperdock manages PHP-FPM, Nginx, Redis, Horizon and scheduler.'

horizon-status: ## Show Horizon status
	@$(EXEC) php artisan horizon:status --no-interaction
	@$(EXEC) php artisan horizon:supervisors --no-interaction

runtime-init: ## Reinitialize generated Laravel runtime volumes
	@$(COMPOSE) stop app
	@$(TOOLS) runtime-init

migrate: env ## Run database migrations
	@$(COMPOSE) up -d --wait postgres
	@$(COMPOSE) exec -T postgres sh -s < ../infra/postgres/ensure-db-roles.sh
	@$(TOOLS) migrator

migrate-status: ## Show migration status
	@$(EXEC) php artisan migrate:status --no-interaction

stop down: ## Stop containers and preserve volumes
	@$(COMPOSE) --profile tools down --remove-orphans

restart: up ## Restart the local stack

ps: ## Show services
	@$(COMPOSE) --profile '*' ps

logs: ## Follow service logs
	@$(COMPOSE) --profile '*' logs -f --tail=100

logs-app: ## Follow Larasuperdock logs
	@$(COMPOSE) logs -f --tail=100 app

logs-file: ## Follow storage/logs/laravel.log
	@tail -n 100 -f storage/logs/laravel.log

logs-db: ## Follow PostgreSQL logs
	@$(COMPOSE) logs -f --tail=100 postgres

shell: ## Open shell in Larasuperdock
	@$(COMPOSE) exec app bash

artisan: ## Run Artisan; use make artisan ARGS='route:list'
	@$(EXEC) php artisan $(ARGS)

composer: ## Run Composer; use make composer ARGS='show'
	@$(TOOLS) dependencies composer $(ARGS)

composer-lock: env ## Deliberately resolve and create/update composer.lock
	@$(TOOLS) dependencies composer update --no-install --prefer-dist --no-interaction --no-progress

lint: buildapp ## Validate Composer and PHP formatting
	@$(TOOLS) dependencies composer validate --strict --no-check-publish --no-check-all
	@$(TOOLS) dependencies composer format:check

validate-composer: env ## Validate composer.json and composer.lock
	@$(TOOLS) dependencies composer validate --strict --no-check-publish --no-check-all

audit: env ## Check locked PHP dependencies for known advisories
	@$(TOOLS) dependencies composer audit --locked

pint: buildapp ## Check PHP formatting
	@$(TOOLS) dependencies composer format:check

pint-fix: buildapp ## Format PHP sources
	@$(TOOLS) dependencies sh -c 'composer format && composer format:check'

test: buildapp ## Run PHPUnit with isolated SQLite and no network
	@$(TOOLS) tests

test-unit: buildapp ## Run the PHPUnit unit suite in isolation
	@$(TOOLS) tests php vendor/bin/phpunit --testsuite=Unit

test-architecture: buildapp ## Check backend architectural boundaries
	@$(TOOLS) tests php vendor/bin/phpunit tests/Unit/ArchitectureBoundariesTest.php

test-concurrency: buildapp ## Test concurrent bookings in disposable PostgreSQL
	@bash scripts/test-concurrent-bookings.sh
