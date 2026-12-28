# Coding Standards (Review Guide)

Rules for **code review** judgement calls not already enforced by ESLint, Stylelint, or Prettier. Read this file when reviewing a diff alongside the relevant doc in `docs/architecture/`.

## Contracts & Boundaries

- **Single contract source:** Derive request, payload, and component data types from `@kajet/shared-contracts` instead of re-declaring matching object shapes in `apps/web` or `apps/web-e2e`.
- **Prisma enum mapping:** Map `@kajet/shared-contracts` string enums via explicit lookup records before comparing against Prisma enum values (including `Set.has()` and `Map.get()`), since TypeScript widening hides mismatches.
- **Canonical domain terms:** Use `GLOSSARY.md` terms in identifiers, UI copy, and test fixtures.

## Frontend (`apps/web`)

- **Direct `translate()` keys:** Pass literal translation keys directly to `translate('KEY')`. Reserve `marker()` for keys stored in lookup maps, state, or constants consumed dynamically elsewhere.
- **Shared `@ui/*` primitives:** Reuse existing components in `apps/web/src/app/shared/ui/` (for example `zen-alert`, `zen-dialog`, `zen-drawer`, `zen-loading`) before introducing custom markup or directives.
- **Theme tokens over recomputed colors:** Consume existing `--zen-*` and semantic theme variables via `var(--...)` instead of duplicating `color-mix()` expressions already defined in `_zen-contracts.scss`.

## Testing (`apps/web`, `apps/api`, `apps/web-e2e`)

- **Fresh `setup()` state:** Create `vi.fn()` spies and mutable mocks inside each `describe` block's `setup()` factory rather than sharing `describe`-scoped spies across tests.
- **Playwright POM boundary:** Keep locators and DOM traversal (`querySelector`, `querySelectorAll`, `closest`) inside `*.page.ts` Page Object Models so `*.spec.ts` files stay at the user-action and assertion layer.

## PR Hygiene

- **Issue linking:** Confirm implementation PR bodies include `Closes #<issue>` so merged work closes its tracking issue automatically.
- **Current UI proof:** When a PR embeds live Playwright screenshots, verify they were regenerated after the final UI commit in the branch.
