# Build, test and lint the SPA. Run `make` or `make help` for the targets.

IMAGE       ?= tmd-spa:dev
APP_VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null)
APP_COMMIT  ?= $(shell git rev-parse HEAD 2>/dev/null)

.DEFAULT_GOAL := help

.PHONY: help build dev preview test lint fmt fmt-check vuln check hooks docker clean

help: ## List the targets
	@awk 'BEGIN {FS = ":.*## "} /^[a-z-]+:.*## / {printf "  %-10s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

node_modules: package.json package-lock.json
	npm ci
	@touch node_modules

build: node_modules ## Type-check and build the SPA into dist/
	npm run build

dev: node_modules ## Run the Vite dev server (API at VITE_API_BASE_URL, set in .env.development, copied from .env.example)
	npm run dev

preview: build ## Serve the built dist/ locally
	npm run preview

test: node_modules ## Run the unit tests (Vitest)
	npm test

lint: node_modules ## Lint with oxlint (warnings fail)
	npm run lint

fmt: node_modules ## Format with Prettier
	npm run format

fmt-check: node_modules ## Fail on unformatted files
	npm run format:check

vuln: ## Check the runtime dependencies for known vulnerabilities
	npm audit --omit=dev --audit-level=high

check: lint fmt-check test build ## What CI and the pre-commit hook check

hooks: ## Enable the versioned git hooks in .githooks/ for this clone
	git config core.hooksPath .githooks
	@echo "git hooks enabled (.githooks)"

# The API URL comes from a mounted config.json or API_BASE_URL at runtime;
# VITE_API_BASE_URL is only a baked-in fallback.
docker: ## Build the nginx image
	docker build --build-arg VITE_API_BASE_URL=$(API_BASE_URL) --build-arg APP_VERSION=$(APP_VERSION) --build-arg APP_COMMIT=$(APP_COMMIT) -t $(IMAGE) .

clean: ## Remove build output
	rm -rf dist
