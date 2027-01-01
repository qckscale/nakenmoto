# NakenMoto: development on the host, and the test environment in Docker.

SHELL := /bin/bash

# Compose interpolates ${MOTO_*} from the root .env and reads the runtime secrets from
# apps/web/.env.local. Both files are optional and gitignored, so $(wildcard) drops whichever
# is missing; with several --env-file flags the last file wins on a duplicate key.
COMPOSE ?= docker compose $(foreach f,$(wildcard .env apps/web/.env.local),--env-file $(f))

.DEFAULT_GOAL := help

.PHONY: help dev build-web lint studio up down build logs ps health

help: ## List the available targets
	@grep -hE '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

dev: ## Run the Next.js dev server on the host (localhost:3000)
	npm run dev

build-web: ## Production build of apps/web on the host
	npm run build

lint: ## Run ESLint over apps/web
	npm run lint

studio: ## Run the Sanity Studio dev server
	npm run studio:dev

up: ## Build the image and start the web container detached
	$(COMPOSE) up --build -d

down: ## Stop the compose stack
	$(COMPOSE) down

build: ## Build the compose image without starting anything
	$(COMPOSE) build

logs: ## Follow the compose logs
	$(COMPOSE) logs -f --tail=100

ps: ## Show the compose services and their health
	$(COMPOSE) ps

# Make cannot see compose's own interpolation, so this sources the root .env to pick up the
# same MOTO_BIND_ADDRESS / MOTO_WEB_PORT and otherwise falls back to the compose defaults
# (127.0.0.1:3001). Deliberately simple: a plain `source`, so a value with spaces or a shell
# metacharacter in .env is not supported here — the MOTO_* values are hosts and ports.
health: ## Curl the published /api/health endpoint
	@set -a; [ -f .env ] && . ./.env; set +a; \
		url="http://$${MOTO_BIND_ADDRESS:-127.0.0.1}:$${MOTO_WEB_PORT:-3001}/api/health"; \
		echo "GET $$url"; \
		curl -fsS "$$url" && echo
