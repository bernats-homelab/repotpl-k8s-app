# Everything runs in containers (docs/adr/033 and the template): no Node or Postgres on the machine, only Docker and
# the tools of scripts/setup-tools.sh. The Node image is pinned by digest here and in the Dockerfile; keep them equal.
SHELL := /usr/bin/env bash
.SHELLFLAGS := -euo pipefail -c
.DEFAULT_GOAL := help

export PATH := $(HOME)/.local/bin:$(PATH)

# Renovate updates this digest through the regex manager of renovate.json (the Dockerfile has its own).
NODE_IMAGE := node:26.13.0-alpine@sha256:8996bb5821d62a8fd9bb27c1cb07462f3fdce6e47d640c6a881ead0b064ce216
COMPOSE_PROJECT := app-template-dev
NODE_RUN := docker run --rm -v $(CURDIR):/app -w /app $(NODE_IMAGE)
# The integration tests and the e2e reach the dev Postgres on 127.0.0.1 (compose.yaml publishes it): host network.
TEST_DATABASE_URL := postgres://app:app@127.0.0.1:5432/app
INTEGRATION_RUN := docker run --rm --network host -v $(CURDIR):/app -w /app -e TEST_DATABASE_URL=$(TEST_DATABASE_URL) $(NODE_IMAGE)
# The Playwright image of the version in package.json (@playwright/test), pinned by digest; keep the two in step.
# Keep this image equal to the version of @playwright/test in package.json.
E2E_IMAGE := mcr.microsoft.com/playwright:v1.64.1-noble@sha256:2f05f8a734509a7b3f26a912639488ee08f58a7b292d14d62271bcff9038768f
E2E_RUN := docker run --rm --ipc=host --network host -v $(CURDIR):/app -w /app -e TEST_DATABASE_URL=$(TEST_DATABASE_URL) -e CI=1 $(E2E_IMAGE)
DEV_RUN := docker run --rm -it --network $(COMPOSE_PROJECT)_default -v $(CURDIR):/app -w /app \
	-e DATABASE_URL=postgres://app:app@db:5432/app -e OTEL_EXPORTER_OTLP_ENDPOINT=http://otelcol:4318 \
	-p 3000:3000 $(NODE_IMAGE)

.PHONY: help deps lint validate install unit architecture contract integration e2e test build build-app run db db-stop dev migrations-lock

help: ## List the targets
	@grep -hE '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

deps: ## Install the tools (versions and sha256 pinned) in ~/.local/bin
	./scripts/setup-tools.sh

lint: ## Every pre-commit hook on every file
	pre-commit run --all-files

validate: ## kubeconform and kube-linter on deploy/base
	./scripts/validate-manifests.sh

install: ## npm ci in the Node container (node_modules stays in the repo, ignored by git)
	$(NODE_RUN) npm ci

# The stamp is touched in the container too: npm ci creates node_modules as root there, and the runner cannot touch it.
node_modules: package-lock.json
	$(NODE_RUN) sh -c 'npm ci && touch node_modules'

unit: node_modules ## Unit tests
	$(NODE_RUN) npm run test:unit

architecture: node_modules ## Rules of the code's shape (imports, where postgres and the environment may appear)
	$(NODE_RUN) npm run test:architecture

contract: node_modules ## The response shapes of the API
	$(NODE_RUN) npm run test:contract

migrations-lock: node_modules ## Lock the SQL of a new migration (never edit a published one)
	$(NODE_RUN) node scripts/migrations-lock.mjs

integration: build-app db ## The built server against a fresh database per test file (needs Docker for the Postgres)
	$(INTEGRATION_RUN) npm run test:integration

e2e: build-app db node_modules ## Playwright on the built server, phone-sized browser (Pixel 7), in the Playwright image
	$(E2E_RUN) npx playwright test

test: lint unit architecture contract validate ## Everything that runs without a database

build-app: node_modules ## nuxt build in the Node container
	$(NODE_RUN) npx nuxt build

build: ## The production image (Docker)
	docker build -t app-local .

run: build ## The production image as the cluster runs it: read-only root, port 8080
	docker run --rm -p 8080:8080 --read-only --tmpfs /tmp app-local

db: ## Start the Postgres and the collector of the dev loop (compose.yaml)
	docker compose -p $(COMPOSE_PROJECT) up -d --wait db otelcol

db-stop: ## Stop them (the data stays)
	docker compose -p $(COMPOSE_PROJECT) down

dev: db node_modules ## The app with hot reload on http://localhost:3000, against the dev Postgres and collector
	$(DEV_RUN) npx nuxt dev --host 0.0.0.0
