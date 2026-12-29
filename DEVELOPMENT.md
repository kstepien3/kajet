# Development

Local setup, workspace architecture, and quality gates for contributing to Kajet. User-facing product docs live in [`README.md`](README.md); contributor workflow rules in [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Prerequisites

- **Node.js 24** (`.nvmrc`; `nvm use` or `fnm use`)
- **pnpm 10.18.3** (`packageManager` field — `corepack enable` picks it up)
- **Docker** with Compose (for PostgreSQL 19 and Redis 7)

## Setup & run

```sh
cp -n .env.example .env   # review defaults; DATABASE_URL/REDIS_URL target the local containers
pnpm install
pnpm services:up          # docker compose up -d --wait (kajet-db, kajet-redis)
pnpm db:generate          # Prisma Client into apps/api/src/generated/prisma
pnpm db:push              # sync schema + apply DB constraints (idempotent SQL)
pnpm dev                  # API on :3000 (Swagger at /api/docs) + web on :4200
```

`pnpm dev` also (re)starts the Docker services with `--wait`. Stop them later with `pnpm services:down`.

### Database workflow (pre-MVP)

The schema is still evolving, so Kajet uses `pnpm db:push` for local sync instead of per-change migrations. `db:push` chains `scripts/db-constraints.mjs`, which applies the PostgreSQL invariants from ADR-0002/ADR-0004 (the `imported`-recipes-are-private `CHECK` and the shopping-list partial unique index). Before the first production Docker release a single `0_init` migration is generated; the container entrypoint then applies it with `prisma migrate deploy` (only when `DATABASE_URL` is set). Standalone helpers: `pnpm db:constraints`, `pnpm db:migrate`, `pnpm db:migrate:deploy`.

## Workspace

| Project                   | Path                    | Role                                                                                                                                                                        |
| ------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web`                     | `apps/web`              | Angular 22 standalone SPA + PWA — zoneless, Signals, Signal Forms, `@ngrx/signals`, Transloco (`en`/`pl`), SCSS `light-dark()` theme tokens                                 |
| `api`                     | `apps/api`              | NestJS 12 modular monolith — REST (`/api` prefix), Zod-first contracts, Prisma 7 + PostgreSQL, `@nestjs/serve-static` for the single-container build                        |
| `api-e2e`                 | `apps/api-e2e`          | Supertest journey tests against a real database                                                                                                                             |
| `web-e2e`                 | `apps/web-e2e`          | Playwright full-stack journeys (built web + API served on :4201 against a dedicated `kajet_e2e` database)                                                                   |
| `@kajet/shared-contracts` | `libs/shared-contracts` | Zod v4 schemas & DTOs shared by web and api                                                                                                                                 |
| `@kajet/nutrition-engine` | `libs/nutrition-engine` | Pure ESM, zero-dependency engine: portion scaling, unit conversion, macro & suggestion math (consumed by the external landing-page repo — keep it framework- and Node-free) |

Nx module boundaries are enforced in `eslint.config.mjs` (`scope:web`, `scope:api`, `scope:shared`, `type:contracts`, `type:domain`). Cloud-only code is isolated under `apps/api/src/cloud/` and loaded exclusively when `KAJET_EDITION=cloud`; everything else must work under `self-hosted`.

## Quality gates

| Command                            | What it does                                                                 |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| `pnpm lint` / `pnpm lint:fix`      | ESLint across all projects (incl. Nx boundary & template rules)              |
| `pnpm stylelint` / `stylelint:fix` | SCSS lint for `apps/web/src`                                                 |
| `pnpm typecheck`                   | TypeScript across the workspace                                              |
| `pnpm format` / `pnpm format:fix`  | Prettier check / write (CI runs the check)                                   |
| `pnpm i18n:find`                   | Fails on Transloco keys unused or missing in `en`/`pl` (CI-enforced)         |
| `pnpm i18n:extract`                | Regenerates translation key reports                                          |
| `pnpm test`                        | Vitest everywhere — includes API tests that need a running PostgreSQL        |
| unit-only test scope               | `pnpm exec nx run-many -t test -p web,api,shared-contracts,nutrition-engine` |
| `pnpm e2e:api`                     | API journeys (needs `pnpm services:up` + `db:push`)                          |
| `pnpm e2e:web`                     | Playwright journeys (builds web + api first; needs the Docker services)      |

Husky hooks run ESLint/Prettier/stylelint/i18n-sort on commit (`nano-staged`) and Conventional Commit checks on messages (`commitlint`).

For sandboxed or CI-like Nx runs, export `NX_DAEMON=false NX_ISOLATE_PLUGINS=false`; see [`AGENTS.md`](AGENTS.md) for agent-specific workflow rules.

## Where to read next

- [`GLOSSARY.md`](GLOSSARY.md) — canonical domain terms (Household, Simple Mode, Kartka z Kajetu, Micro-Step, …)
- [`docs/adr/`](docs/adr/) — architecture decisions (Prisma, private imported recipes, dual-portion planning, Zod-first contracts, UI primitives)
- [`docs/architecture/`](docs/architecture/) — api, features, styling, and testing conventions
- [`docs/plan/roadmap.md`](docs/plan/roadmap.md) — vertical slices and acceptance criteria
- [`docs/releasing.md`](docs/releasing.md) — release-please pipeline, AI release notes, GHCR tags
