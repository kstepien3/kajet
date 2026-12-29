# Kajet

Open-source family cookbook, step-by-step cooking assistant, weekly meal planner, and shared shopping list (`AGPL-3.0-only`).

## Context Pointers

- **Domain terms:** Read [`GLOSSARY.md`](GLOSSARY.md) before naming entities, endpoints, UI copy, or issues; stick to canonical terms.
- **Architecture decisions:** Read [`docs/adr/`](docs/adr/) before changing ORM, recipe ownership/sharing, Open-Core isolation, portion semantics, API validation, or theme/UI boundaries.
- **Testing rules:** Read [`docs/architecture/testing.md`](docs/architecture/testing.md) before writing, editing, or reviewing unit, integration, API E2E, or Playwright tests.
- **Frontend styling & Parents Test:** Read [`docs/architecture/styling.md`](docs/architecture/styling.md) before editing styles, theme tokens, or `@ui/*` primitives.
- **UI reference prototypes & screenshots:** `docs/reference/` is **gitignored** (git-aware search skips it) and holds local prototype `.tsx` files plus `docs/reference/screenshots/`; list it directly and use the file map in [`docs/architecture/styling.md`](docs/architecture/styling.md) when matching UI/UX parity.
- **Frontend feature structure:** Read [`docs/architecture/features.md`](docs/architecture/features.md) before creating features, routes, stores, or i18n keys in `apps/web`.
- **Backend modules & contracts:** Read [`docs/architecture/api.md`](docs/architecture/api.md) before adding NestJS modules, endpoints, Prisma JSONB writes, or AI import pipelines in `apps/api`.
- **Issue tracker & triage:** Issues live in GitHub (`kstepien3/kajet` via `gh` CLI); see [`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md) and [`docs/agents/triage-labels.md`](docs/agents/triage-labels.md).
- **Human dev setup & commands:** Read [`DEVELOPMENT.md`](DEVELOPMENT.md) before local setup, workspace changes, or quality-gate questions.
- **Domain doc layout:** Glossary and ADR usage rules live in [`docs/agents/domain.md`](docs/agents/domain.md).
- **Code review standards:** Read [`CODING_STANDARDS.md`](CODING_STANDARDS.md) during code review.

## Cross-Cutting Invariants

- **Pure ESM nutrition engine:** Keep `@kajet/nutrition-engine` framework-free and Node-free (consumed by the external Angular SSR landing-page repo); `apps/web` is a client-only PWA.
- **Open-Core & single-container:** Keep all core features unlocked under `KAJET_EDITION=self-hosted` (`src/cloud/` isolated per [`docs/architecture/api.md`](docs/architecture/api.md)).
- **Pre-MVP Prisma workflow:** Use `pnpm db:push` for local schema sync while the schema evolves; generate a single `0_init` migration once MVP stabilizes.
- **Private imported recipes:** Keep `sourceType: 'imported'` recipes strictly private across Zod, NestJS services, and PostgreSQL (`ADR-0002`), with concise actionable micro-steps.
- **Household vs. Content Sharing:** `Household` scopes physical-kitchen state (`ShoppingListItem`, `PantryStaple`); recipe and product sharing stay user-owned.
- **The Parents Test:** Applies to `Simple Mode` and shared parent-facing UI (not `Macro Mode`-only surfaces such as `MacroFooter`). `Simple Mode` hides all calories, macros, and nutrition bars; `Macro Mode` reveals them. Follow [`docs/architecture/styling.md`](docs/architecture/styling.md) for touch targets, labels, and theme tokens.
- **i18n & units:** Support `pl` and `en` from day one, defaulting to metric (`g`, `ml`, `kcal`).

## Code Comments

- **Why, not what:** Write comments only for non-obvious invariants, edge cases, or browser/API workarounds. Keep self-explanatory code uncommented (no narration, section banners, or commented-out code).
- **Behavior directly:** Describe what code does directly; omit slice numbers, issue/PR numbers, and task IDs from code, comments, filenames, and test descriptions.
- **HTML/CSS:** Leave `.html` and `.css`/`.scss` files uncommented unless documenting a specific browser hack or non-obvious layout/z-index workaround.
- **Concise TSDoc:** Keep property/signal TSDoc to 1–2 sentences using plain phrasing that survives copy/UI redesigns (skip em-dashes, parenthetical examples, and specific button/banner text).

## Tooling

- **Sandboxed Nx runs:** Set `NX_DAEMON=false NX_ISOLATE_PLUGINS=false` to avoid plugin-worker socket timeouts; the unit/e2e command matrix (including the unit-only test scope) lives in [`DEVELOPMENT.md`](DEVELOPMENT.md).
- **Non-interactive git:** Pass `GIT_TERMINAL_PROMPT=0` on `git` network commands (`fetch`, `push`) so unauthenticated runs fail fast instead of hanging.
