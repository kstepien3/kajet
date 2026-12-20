# Kajet

**Kajet** (_Polish for a classic paper kitchen notebook_) is an open-source **family cookbook, Thermomix-style step-by-step cooking assistant, flexible weekly meal planner, and smart shared shopping list** with optional calorie/macro tracking.

## Philosophy & Core UX

- **Progressive Disclosure ("The Parents Test"):** `Simple Mode` (default) hides all calories, macros, and progress bars for a calm digital family notebook; `Macro Mode` reveals daily nutrition targets, per-meal macros, and lighter swap suggestions.
- **Accessibility First:** Mobile-first PWA, `>= 48px` touch targets, explicit text labels alongside icons, zero swipe-only gestures, warm paper-notebook palette (`#FAF8F4` paper, `#FFFFFF` cards, `#C85A32` terracotta, `#3D6B52` sage, `#2B2622` charcoal).
- **International & Metric-First:** Built for `pl` and `en` from day one, defaulting to metric units (`g`, `ml`, `kcal`).
- **Private Imported Recipes:** Every recipe tracks `sourceType` (`original` | `imported`); imported recipes stay strictly private to the owner or household and are blocked from public publishing at both schema and database layers.
- **Open-Core Model:** Self-hosted Docker deployments unlock 100% of core features (including BYOK / local Ollama AI import); Cloud SaaS modules stay isolated.

## Workspace Architecture

| Project            | Package / Path                                      | Role                                                                                               |
| ------------------ | --------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `web`              | `apps/web`                                          | Angular standalone SPA + PWA (Signals, Reactive Forms, `esbuild`, no SSR)                          |
| `api`              | `apps/api`                                          | NestJS modular monolith (REST, WebSockets, BullMQ, Prisma ORM + `@nestjs/config`)                  |
| `shared-contracts` | `@kajet/shared-contracts` (`libs/shared-contracts`) | Shared Zod validation schemas & TypeScript DTOs                                                    |
| `nutrition-engine` | `@kajet/nutrition-engine` (`libs/nutrition-engine`) | Pure TypeScript, zero-dependency portion scaling, unit conversion, and shopping aggregation engine |

Nx module boundaries are enforced in `eslint.config.mjs` using `scope:web`, `scope:api`, `scope:shared`, `type:contracts`, and `type:domain` tags.

## Self-Hosting with Docker

Kajet ships as a single container (`ghcr.io/kstepien3/kajet`) serving both the NestJS API and the Angular PWA on port `3000`, with PostgreSQL and Redis as companion services.

Create a `compose.yaml` file and a matching `.env` file, then start the stack:

```yaml
# compose.yaml
services:
  kajet:
    image: ghcr.io/kstepien3/kajet:latest
    container_name: kajet
    restart: unless-stopped
    ports:
      - '${PORT:-3000}:3000'
    environment:
      KAJET_EDITION: self-hosted
      PORT: 3000
      DATABASE_URL: postgresql://${POSTGRES_USER:-kajet}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB:-kajet}
      REDIS_URL: redis://redis:6379
      JWT_SECRET_PATH: /app/storage/jwt.secret
      # Optional: set an explicit secret (min 32 chars) instead of auto-generating JWT_SECRET_PATH
      # JWT_SECRET: ${JWT_SECRET}
      # Optional: public origin when served behind a reverse proxy (comma-separated)
      # FRONTEND_URL: https://kajet.example.com
      # SWAGGER_ENABLED: 'false'
    volumes:
      - kajet_storage:/app/storage
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy

  postgres:
    image: postgres:19-alpine
    container_name: kajet-db
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-kajet}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB:-kajet}
    volumes:
      - postgres_data:/var/lib/postgresql
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB']
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: kajet-redis
    restart: unless-stopped
    volumes:
      - redis_data:/data
    healthcheck:
      test: ['CMD', 'redis-cli', 'ping']
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  kajet_storage:
  postgres_data:
  redis_data:
```

```sh
# .env
POSTGRES_USER=kajet
POSTGRES_PASSWORD=change-me-to-a-strong-password
POSTGRES_DB=kajet
PORT=3000
```

```sh
# Start Kajet in the background
docker compose up -d

# Follow application logs
docker compose logs -f kajet

# Upgrade to the latest release
docker compose pull && docker compose up -d
```

- **Image tags:** Use `:latest` for the latest stable release, `:x.y.z` / `:x.y` to pin a version, or `:edge` for builds from `main`.
- **JWT secret persistence:** In `self-hosted` mode, leaving `JWT_SECRET` unset auto-generates a secret at `JWT_SECRET_PATH` (`/app/storage/jwt.secret`); keep the `kajet_storage` volume so sessions survive container restarts.
- **Pre-MVP note:** `apps/api/prisma/migrations/` has not been generated yet. Before deploying to production, the initial `0_init` migration will be included because the container entrypoint runs `prisma migrate deploy` on startup.

## Local Development

### Prerequisites

- Node.js & `pnpm` (`pnpm@10.18.3`)
- Docker / Docker Compose (`postgres:19-alpine` and `redis:7-alpine`)

### Setup & Run

```sh
# 1. Copy environment variables if needed
cp -n .env.example .env

# 2. Install dependencies
pnpm install

# 3. Start PostgreSQL & Redis containers
pnpm services:up

# 4. Generate Prisma Client and sync schema (pre-MVP; single `0_init` migration before first Docker release)
pnpm db:generate
pnpm db:push

# 5. Start API + Web dev servers (with Postgres & Redis)
pnpm dev
```

### Common Commands

```sh
# Run unit tests & lint across workspace
npx nx run-many -t build,lint,test -p shared-contracts,nutrition-engine,api,web

# Stop local Docker services
pnpm services:down
```

## Project Documentation

- [`AGENTS.md`](AGENTS.md) — Agent rules, architectural boundaries, and workflow skill pointers
- [`CLAUDE.md`](CLAUDE.md) — Claude Code entrypoint importing `AGENTS.md`
- [`GLOSSARY.md`](GLOSSARY.md) — Canonical domain glossary and avoided synonyms
- [`docs/adr/`](docs/adr/) — Architecture Decision Records
- [`docs/releasing.md`](docs/releasing.md) — Automated Trunk-Based release pipeline, AI release notes, and GHCR Docker tags
- [`LICENSE`](LICENSE) — `AGPL-3.0-only` open-core license
