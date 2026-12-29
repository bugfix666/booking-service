# Frontend scripts

This folder contains frontend project tooling. It is not shipped as browser runtime code.

## `audit/`

The eight scripts here are invoked by the root `make frontend-audit` target:

- `check-tailwind-contract.sh` — Tailwind plugin/version, CSS module inventory/import order, ownership, `@apply`-only rules and no-inline-style policy.
- `check-theme-accessibility-contract.sh` — light theme, forbidden legacy palette, WCAG contrast and readable focus/selected/disabled states.
- `check-deprecated-react-api.sh` — rejects deprecated React APIs.
- `check-auth-css-contract.sh` — auth composition and auth/form/OTP style ownership.
- `check-public-calendar-ui-contract.sh` — calendar accessibility, date motion and loading-state contracts.
- `check-terminal-viewport-contract.sh` — admin schedule and time-picker contracts.
- `check-homepage-layout-contract.sh` — landing page and shared layout contracts.
- `check-api-proxy-contract.sh` — API routes and Vite proxy/startup recovery contract.

## `lib/`

`check-helpers.sh` defines shared shell assertions used by `check-api-proxy-contract.sh` and `check-deprecated-react-api.sh`. It is sourced, not run as a standalone command.

## `dev/`

- `start-local-background.sh` validates the running backend health and auth routes, starts the project's Vite process in the background, records its PID and API target, and verifies the API proxy. It is used by `make up` and `make frontend-start`.
- `stop-local-background.sh` stops only the Vite PID recorded by this project, after verifying that the PID still belongs to this project's Vite process. It is used by `make frontend-stop` and `make down`.
- `test-live.sh` runs browser sign-in tests against an isolated Laravel server and disposable PostgreSQL 19 database. It is used by `make frontend-test-live`.

All scripts are referenced from the root `Makefile`; none of the current scripts is an unreferenced leftover. Keep the directory structure and update the Makefile when moving or adding a script.
