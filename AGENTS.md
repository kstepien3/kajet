# Kajet

Open-source family cookbook, step-by-step cooking assistant, weekly meal planner, and shared shopping list (`AGPL-3.0-only`).

## Context Pointers

- **Domain terms:** Read [`GLOSSARY.md`](GLOSSARY.md) before naming entities, endpoints, UI copy, or issues; stick to canonical terms.
- **Architecture decisions:** Read [`docs/adr/`](docs/adr/) before changing ORM, recipe ownership/sharing, Open-Core isolation, or portion semantics.
- **Issue tracker:** Issues and specs live in GitHub (`kstepien3/kajet` via `gh` CLI); see [`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md).
- **Triage labels:** Canonical label mapping lives in [`docs/agents/triage-labels.md`](docs/agents/triage-labels.md).
- **Domain doc layout:** Single-glossary rules live in [`docs/agents/domain.md`](docs/agents/domain.md).

## Architecture & Open-Core Rules

- **Frontend vs. SSR boundary:** `apps/web` is a client-only Angular SPA + PWA (no SSR). Keep `@kajet/nutrition-engine` pure ESM TypeScript with zero framework or Node dependencies so the separate private Angular SSR landing-page repo can consume it directly.
- **Open-Core edition split:** Keep all core features unlocked when `KAJET_EDITION=self-hosted` (default). Isolate Cloud-only SaaS features (billing, quotas, multi-tenancy) inside `apps/api/src/cloud/`, loaded only via `CloudModule.forEdition()` when `KAJET_EDITION=cloud`.
- **Single-container target:** Self-hosted production builds serve the compiled `apps/web` bundle from `apps/api` (`@nestjs/serve-static`).

## Non-Negotiable Domain & UX Invariants

- **Private imported recipes:** Every `Recipe` is user-owned (`ownerUserId`) with `sourceType` (`original` | `imported`) and optional `sourceUrl`. Keep `imported` recipes strictly private across Zod, NestJS services, and the PostgreSQL `CHECK` constraint, transforming imported text into concise actionable micro-steps.
- **Household vs. Content Sharing:** `Household` scopes physical-kitchen state (`ShoppingListItem`, `PantryStaple`); keep recipe and product sharing across households independent via user ownership.
- **The Parents Test:** `Simple Mode` hides all calories, macros, and nutrition bars; `Macro Mode` reveals them. Enforce `>= 48px` touch targets, explicit text labels alongside icons, button/menu alternatives for every gesture, and the warm paper tokens in `apps/web/src/styles.scss`.
- **i18n & units:** Support `pl` and `en` from day one, defaulting to metric (`g`, `ml`, `kcal`).
- **AI imports:** Keep one canonical English prompt per import flow, parameterized with `target_language` and `unit_system`, validated against `@kajet/shared-contracts` Zod schemas, and paired with raw-text/screenshot fallback.
