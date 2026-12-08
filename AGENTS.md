# Kajet

Open-source family cookbook, step-by-step cooking assistant, weekly meal planner, and shared shopping list (`AGPL-3.0-only`).

## Context Pointers

- **Domain terms:** Read [`GLOSSARY.md`](GLOSSARY.md) before naming entities, endpoints, UI copy, or issues; stick to canonical terms.
- **Architecture decisions:** Read [`docs/adr/`](docs/adr/) before changing ORM, recipe ownership/sharing, Open-Core isolation, portion semantics, API validation, or theme/UI boundaries.
- **Testing rules:** Read [`docs/architecture/testing.md`](docs/architecture/testing.md) before writing, editing, or reviewing unit, integration, API E2E, or Playwright tests.
- **Frontend styling & Parents Test:** Read [`docs/architecture/styling.md`](docs/architecture/styling.md) before editing styles, theme tokens, or `@ui/*` primitives.
- **Frontend feature structure:** Read [`docs/architecture/features.md`](docs/architecture/features.md) before creating features, routes, stores, or i18n keys in `apps/web`.
- **Backend modules & contracts:** Read [`docs/architecture/api.md`](docs/architecture/api.md) before adding NestJS modules, endpoints, or Prisma JSONB writes in `apps/api`.
- **Issue tracker & triage:** Issues live in GitHub (`kstepien3/kajet` via `gh` CLI); see [`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md) and [`docs/agents/triage-labels.md`](docs/agents/triage-labels.md).
- **Domain doc layout:** Single-glossary rules live in [`docs/agents/domain.md`](docs/agents/domain.md).

## Architecture & Open-Core Rules

- **Frontend vs. SSR boundary:** `apps/web` is a client-only Angular SPA + PWA (no SSR). Keep `@kajet/nutrition-engine` pure ESM TypeScript with zero framework or Node dependencies so the separate private Angular SSR landing-page repo can consume it directly.
- **Open-Core edition split:** Keep all core features unlocked when `KAJET_EDITION=self-hosted` (default). Isolate Cloud-only SaaS features (billing, quotas, multi-tenancy) inside `apps/api/src/cloud/`, loaded only via `CloudModule.forEdition()` when `KAJET_EDITION=cloud`.
- **Single-container target:** Self-hosted production builds serve the compiled `apps/web` bundle from `apps/api` (`@nestjs/serve-static`).
- **Pre-MVP Prisma workflow:** Use `pnpm db:push` (`prisma db push --config apps/api/prisma7.config.ts`) for local schema sync while the schema evolves; do not commit incremental Prisma migrations yet. Generate a single clean initial migration (`0_init`) once the MVP schema stabilizes before the first Docker release.

## Non-Negotiable Domain & UX Invariants

- **Private imported recipes:** Every `Recipe` is user-owned (`ownerUserId`) with `sourceType` (`original` | `imported`) and optional `sourceUrl`. Keep `imported` recipes strictly private across Zod, NestJS services, and the PostgreSQL `CHECK` constraint, transforming imported text into concise actionable micro-steps.
- **Household vs. Content Sharing:** `Household` scopes physical-kitchen state (`ShoppingListItem`, `PantryStaple`); keep recipe and product sharing across households independent via user ownership.
- **The Parents Test:** `Simple Mode` hides all calories, macros, and nutrition bars; `Macro Mode` reveals them. Enforce `>= 48px` touch targets, explicit text labels alongside icons, button/menu alternatives for every gesture, and the warm paper tokens in `apps/web/src/theme/`.
- **i18n & units:** Support `pl` and `en` from day one, defaulting to metric (`g`, `ml`, `kcal`).
- **AI imports:** Keep one canonical English prompt per import flow, parameterized with `target_language` and `unit_system`, validated against `@kajet/shared-contracts` Zod schemas, and paired with file-upload/screenshot fallback. Keep attribution minimal (`sourceUrl`, `sourceAuthor`, `sourceAuthorUrl`) — never categorize imported sources by platform.

## Tooling

- **Sandboxed Nx runs:** Set `NX_DAEMON=false NX_ISOLATE_PLUGINS=false` to avoid plugin-worker socket timeouts; scope unit-only runs to `nx run-many -t test -p web,api,shared-contracts,nutrition-engine` (`pnpm test` includes `api-e2e:test`, which requires PostgreSQL).
