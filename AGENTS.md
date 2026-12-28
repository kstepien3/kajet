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
- **Domain doc layout:** Glossary and ADR usage rules live in [`docs/agents/domain.md`](docs/agents/domain.md).

## Cross-Cutting Invariants

- **Pure ESM nutrition engine:** Keep `@kajet/nutrition-engine` framework-free and Node-free (consumed by the external Angular SSR landing-page repo); `apps/web` is a client-only PWA.
- **Open-Core & single-container:** Keep all core features unlocked under `KAJET_EDITION=self-hosted` (`src/cloud/` isolated per [`docs/architecture/api.md`](docs/architecture/api.md)).
- **Pre-MVP Prisma workflow:** Use `pnpm db:push` for local schema sync while the schema evolves; generate a single `0_init` migration once MVP stabilizes.
- **Private imported recipes:** Keep `sourceType: 'imported'` recipes strictly private across Zod, NestJS services, and PostgreSQL (`ADR-0002`), with concise actionable micro-steps.
- **Household vs. Content Sharing:** `Household` scopes physical-kitchen state (`ShoppingListItem`, `PantryStaple`); recipe and product sharing stay user-owned.
- **The Parents Test:** Applies to `Simple Mode` and shared parent-facing UI (not `Macro Mode`-only surfaces such as `MacroFooter`). `Simple Mode` hides all calories, macros, and nutrition bars; `Macro Mode` reveals them. Follow [`docs/architecture/styling.md`](docs/architecture/styling.md) for touch targets, labels, and theme tokens.
- **i18n & units:** Support `pl` and `en` from day one, defaulting to metric (`g`, `ml`, `kcal`).

## Code Comments

- **Minimal comments (why, not what):** Omit comments whenever the code is self-explanatory. Only comment non-obvious invariants, edge cases, or browser/API workarounds. Never narrate what the next line does, add section banners (`// ---`), or leave commented-out code.
- **No slice, issue, or task labels:** Never reference slice numbers, issue/PR numbers, or task IDs (`Slice 5C`, `issue #54`, `#72`, `Task #123`) in code, comments, filenames, or test descriptions. Describe what the code does directly.
- **No HTML/CSS comments:** Do not add comments in `.html` or `.css`/`.scss` files unless documenting a specific browser hack or non-obvious z-index/layout workaround.
- **Concise TSDoc:** Keep TSDoc on properties/signals to 1–2 sentences. Avoid em-dashes (`—`), parenthetical examples (`(e.g. ...)`), and fragile UI copy references (button labels, banner text) that go stale on redesigns.

## Tooling

- **Sandboxed Nx runs:** Set `NX_DAEMON=false NX_ISOLATE_PLUGINS=false` to avoid plugin-worker socket timeouts; scope unit-only runs to `nx run-many -t test -p web,api,shared-contracts,nutrition-engine` (`pnpm test` includes `api-e2e:test`, which requires PostgreSQL).
- **Non-interactive git:** Pass `GIT_TERMINAL_PROMPT=0` on `git` network commands (`fetch`, `push`) so unauthenticated runs fail fast instead of hanging.
