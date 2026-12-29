.DEFAULT_GOAL := help
SHELL := /bin/bash
PNPM := bash $(CURDIR)/scripts/pnpm.sh

.PHONY: help doctor doctor-frontend env up start down stop restart ps logs logs-file backend-test backend-test-architecture backend-audit backend-test-concurrency backend-test-otp-config frontend-install frontend-start frontend-stop frontend-test frontend-test-ui frontend-test-live frontend-build frontend-audit composer-lock pnpm-lock lockfiles lint format test

help: ## List project commands
	@grep -E '^[a-zA-Z0-9_-]+:.*## ' $(MAKEFILE_LIST) | sort | awk 'BEGIN{FS=":.*## "}{printf "%-20s %s\n", $$1,$$2}'

doctor: doctor-frontend ## Verify Docker and the pinned frontend toolchain
	@$(MAKE) -C backend doctor

doctor-frontend: ## Verify the pinned frontend toolchain
	@bash scripts/check-toolchain.sh

env: ## Initialize local backend secrets
	@$(MAKE) -C backend env

composer-lock: ## Deliberately resolve backend dependencies in the pinned Docker image
	@$(MAKE) -C backend composer-lock

pnpm-lock: doctor-frontend ## Deliberately resolve and create/update frontend/pnpm-lock.yaml
	@cd frontend && $(PNPM) install --lockfile-only --no-frozen-lockfile

lockfiles: composer-lock pnpm-lock ## Deliberately resolve both dependency lock-files

frontend-install: doctor-frontend ## Install frontend dependencies from the committed lock-file only
	@test -s frontend/pnpm-lock.yaml || { echo 'ERROR: frontend/pnpm-lock.yaml is missing. Run `make pnpm-lock` deliberately, then commit the generated file.' >&2; exit 1; }
	@cd frontend && $(PNPM) install --frozen-lockfile

up start: doctor frontend-install ## Start Larasuperdock backend and host Vite frontend
	@$(MAKE) -C backend up
	@bash frontend/scripts/dev/start-local-background.sh
	@printf '\nBooking Service: http://localhost:5173\nBackend API:     http://127.0.0.1:%s\n' "$$(sed -n 's/^APP_PORT=//p' backend/.env | tail -n 1)"

frontend-start: doctor-frontend ## Start Vite against the running Larasuperdock backend
	@bash frontend/scripts/dev/start-local-background.sh

frontend-stop: ## Stop only the Vite process started by this project
	@bash frontend/scripts/dev/stop-local-background.sh

ifeq ($(filter blue green,$(ENV)),)
down stop: frontend-stop ## Stop Vite and Larasuperdock; preserve PostgreSQL data
	@$(MAKE) -C backend down
endif

restart: up ## Reapply the full local bootstrap

ps: ## Show backend containers
	@$(MAKE) -C backend ps

logs: ## Follow backend container stdout/stderr
	@$(MAKE) -C backend logs

logs-file: ## Follow Laravel storage/logs/laravel.log
	@$(MAKE) -C backend logs-file

backend-test: ## Run PHPUnit in Larasuperdock
	@$(MAKE) -C backend test

backend-test-architecture: ## Check backend architectural boundaries
	@$(MAKE) -C backend test-architecture

backend-audit: ## Check locked PHP dependencies for known advisories
	@$(MAKE) -C backend audit

backend-test-concurrency: ## Test concurrent bookings in disposable PostgreSQL
	@$(MAKE) -C backend test-concurrency

backend-test-otp-config: ## Check the local Compose OTP defaults
	@bash backend/scripts/test-local-otp-config.sh

lint: ## Validate backend Composer files and check PHP formatting
	@$(MAKE) -C backend lint

format: ## Format backend PHP sources with Laravel Pint (same as the reference project)
	@$(MAKE) -C backend pint-fix

frontend-build: doctor-frontend ## Build the React frontend
	@test -s frontend/pnpm-lock.yaml || { echo 'ERROR: frontend/pnpm-lock.yaml is missing. Run `make pnpm-lock` deliberately, then commit the generated file.' >&2; exit 1; }
	@cd frontend && $(PNPM) build

frontend-test: doctor-frontend ## Run frontend behavior tests
	@cd frontend && $(PNPM) test

frontend-test-ui: doctor-frontend ## Check responsive geometry in Chromium (install browser first)
	@cd frontend && $(PNPM) test:ui

frontend-test-live: doctor frontend-install ## Test real client sign-in with disposable PostgreSQL (install Chromium first)
	@$(MAKE) -C backend buildapp
	@bash frontend/scripts/dev/test-live.sh

frontend-audit: ## Validate frontend contracts and reject deprecated React APIs
	@bash frontend/scripts/audit/check-tailwind-contract.sh
	@bash frontend/scripts/audit/check-theme-accessibility-contract.sh
	@bash frontend/scripts/audit/check-deprecated-react-api.sh
	@bash frontend/scripts/audit/check-auth-css-contract.sh
	@bash frontend/scripts/audit/check-public-calendar-ui-contract.sh
	@bash frontend/scripts/audit/check-terminal-viewport-contract.sh
	@bash frontend/scripts/audit/check-homepage-layout-contract.sh
	@bash frontend/scripts/audit/check-api-proxy-contract.sh

test: backend-test-otp-config backend-test frontend-audit frontend-test frontend-build frontend-test-ui frontend-test-live backend-test-concurrency ## Run all checks, including browser and PostgreSQL integration tests

# bugfix666/deploy-laravel-blue-green supplies ENV, PORT and IMAGE.
ifneq ($(filter blue green,$(ENV)),)
PROD := docker compose --env-file $(ENV)/.env --env-file .env -f docker-compose.prod.yml
RELEASE := $(CURDIR)/releases/$(lastword $(subst :run-, ,$(IMAGE)))
# Prefer a pre-existing server key. Both slots must decrypt the same session cookie.
export APP_KEY := $(shell sed -n 's/^APP_KEY=\(base64:.*\)/\1/p' $(wildcard .env) blue/.env | head -n 1)

.PHONY: deploy-env deploy-blue deploy-green switch-to-blue switch-to-green
deploy-env:
	@set -eu; \
	chmod 600 blue/.env green/.env; \
	[[ "$$APP_KEY" =~ ^base64:[A-Za-z0-9+/]{43}=$$ ]] || { echo 'Missing or invalid shared APP_KEY.' >&2; exit 1; }; \
	if [[ -e .env ]]; then \
	    [[ -s .env ]] || { echo 'Shared .env is empty. Restore it before deploying.' >&2; exit 1; }; \
	    chmod 600 .env; exit 0; \
	fi; \
	volumes=$$(docker volume ls -q --filter "label=com.docker.compose.project=$${COMPOSE_PROJECT_NAME:-booking-service-deploy}" --filter label=com.docker.compose.volume=postgres_data); \
	[[ -z "$$volumes" && ! -s Caddyfile ]] || { echo 'Existing deployment without .env. Restore the original database credentials.' >&2; exit 1; }; \
	tmp=$$(mktemp .env.XXXXXX); trap 'rm -f -- "$$tmp"' EXIT; \
	owner=$$(openssl rand -hex 32); app=$$(openssl rand -hex 32); \
	printf 'APP_KEY=%s\nPOSTGRES_PASSWORD=%s\nAPP_DB_PASSWORD=%s\n' "$$APP_KEY" "$$owner" "$$app" > "$$tmp"; \
	if ! grep -q '^AUTH_OTP_CODE=.' "$$ENV/.env"; then \
	    random=$$(openssl rand -hex 2); printf 'AUTH_OTP_CODE=%04d\n' "$$((16#$$random % 10000))" >> "$$tmp"; \
	fi; \
	ln "$$tmp" .env; echo 'Created shared .env (mode 600).'

deploy-blue deploy-green:
	@set -eu; current=$$(cat .current_slot); \
	[[ "$@" == "deploy-$$ENV" && "$$current" =~ ^(blue|green)$$ && "$$current" != "$$ENV" && ! -e RECOVERY_REQUIRED ]]; \
	[[ ! -s Caddyfile ]] || grep -qx "# slot: $$current" Caddyfile; \
	test -s "$(RELEASE)/frontend/index.html"; \
	sha256sum --check "$(RELEASE)/config.sha256"; \
	cd "$(RELEASE)" && sha256sum --check --quiet files.sha256
	@$(MAKE) --no-print-directory deploy-env
	@set -eu; \
	[[ -f Caddyfile ]] || touch Caddyfile; \
	domain=$$(sed -n 's/^BOOKING_DOMAIN=//p' .env "$$ENV/.env" | head -n 1); \
	url=$$(sed -n 's/^APP_URL=//p' .env "$$ENV/.env" | head -n 1); \
	[[ "$$domain" =~ ^[a-zA-Z0-9.-]+$$ && "$$PORT" =~ ^[0-9]+$$ && "$$url" == "https://$$domain" ]]; \
	sed -e "s|__SLOT__|$$ENV|g" -e "s|__DOMAIN__|$$domain|g" -e "s|__PORT__|$$PORT|g" \
	    -e "s|__FRONTEND__|$(RELEASE)/frontend|g" -e "s|__ASSETS_ROOT__|$(CURDIR)/static|g" \
	    "$(RELEASE)/Caddyfile.template" > "$$ENV/Caddyfile"; \
	caddy validate --config "$$ENV/Caddyfile" --adapter caddyfile
	@set -e; mkdir -p static/assets; for asset in "$(RELEASE)"/frontend/assets/*; do \
	    file="static/assets/$${asset##*/}"; \
	    if [[ -e "$$file" ]]; then cmp "$$asset" "$$file"; else cp "$$asset" "$$file"; fi; \
	done
	@set -euo pipefail; \
	log=$$(mktemp); trap 'rm -f -- "$$log"' EXIT; \
	delay=5; \
	for attempt in 1 2 3 4; do \
	    if $(PROD) pull $(ENV) 2>&1 | tee "$$log"; then break; fi; \
	    if (( attempt == 4 )) || ! grep -Eiq 'TLS handshake timeout|i/o timeout|context deadline exceeded|connection (timed out|reset by peer)|temporary failure in name resolution|unexpected EOF' "$$log"; then exit 1; fi; \
	    echo "Network error pulling $$IMAGE (attempt $$attempt/4). Retrying in $$delay seconds."; \
	    sleep "$$delay"; delay=$$((delay * 2)); \
	done
	@$(PROD) run --rm --no-deps -T --entrypoint php $(ENV) scripts/deploy-health-check.php --config-only
	@$(PROD) up -d --wait postgres redis
	@$(PROD) exec -T postgres sh -s -- --owner-migrates < "$(RELEASE)/ensure-db-roles.sh"
	@$(PROD) run --rm --no-deps -T migrator
	@set -e; trap '$(PROD) stop $(ENV)' ERR; \
	$(PROD) up -d --no-deps --wait --wait-timeout 180 $(ENV); \
	$(PROD) exec -T $(ENV) php scripts/deploy-health-check.php

# During rollback ENV is still the failed candidate. Restore both the API and frontend.
switch-to-blue switch-to-green:
	@set -eu; target=$(@:switch-to-%=%); \
	if [[ "$$target" == "$$ENV" ]]; then \
	    cp Caddyfile Caddyfile.previous; touch RECOVERY_REQUIRED; \
	    cp "$$target/Caddyfile" Caddyfile.next; \
	else \
	    test -f RECOVERY_REQUIRED; cp Caddyfile.previous Caddyfile.next; \
	fi; \
	mv Caddyfile.next Caddyfile; sudo -n systemctl reload caddy; rm -f RECOVERY_REQUIRED; \
	if [[ "$$target" != "$$ENV" ]]; then $(PROD) stop "$$ENV"; fi

down:
	@test ! -e RECOVERY_REQUIRED && grep -qx "# slot: $$(cat .current_slot)" Caddyfile && ! grep -qx "# slot: $(ENV)" Caddyfile
	@$(PROD) stop $(ENV)
endif
