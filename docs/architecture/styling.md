# Styling Architecture & Parents Test Theme

## Core Principles

1. **Enforced SCSS & CSS Rules:** `.stylelintrc.json` blocks `::ng-deep`/`/deep/`/`>>>`, unnamespaced `@use`, raw colors/hex/color functions, raw `rem`/`px`/`em` values on `font-size`/`padding*`/`margin*`/`gap*`, custom property declarations (`/^--/`), and `zen-*` element selectors outside `apps/web/src/theme/` (with `apps/web/src/app/shared/ui/` exempted for primitive contracts).
2. **All Shared UI in `@ui/*`:** Generic primitives live in `apps/web/src/app/shared/ui/`. Features must not write raw ad-hoc buttons, inputs, or duplicate form controls. Documented exceptions: `ShoppingItemRow`'s `row-toggle` is a raw full-width transparent text button (the item name doubles as the check tap target), and `AisleGroupCard`'s `aisle-header-toggle` / `PantryStaplesAccordion`'s `pantry-header-toggle` are heading-wrapped full-width accordion header buttons (where `zen-details`'s `<details>`/`<summary>` Show/Hide widget does not fit).
3. **Centralized Theme Contracts & Variant APIs:** Global `--zen-*` contracts and surface/domain theme rules live in `apps/web/src/theme/` (`_zen-contracts.scss`, `_surfaces.scss`, `_meal-slots.scss`). Feature and domain stylesheets consume tokens via `var(--...)` and set only layout/positioning (`flex`, `grid`, `width`, `margin`) on `@ui/*` hosts; visual variants and sizes are configured via standard `@ui/*` `@Input()` APIs (`variant`, `size`, `shape`, `zen-segmented`) and the generic `.surface-card` / `.surface-sunken` / `.action-bar` / `.compact-controls` theme classes plus the `.timer-pill` control tier (solid `--card` pill fill painted by each Background Timer pill container inside the timer bar).
4. **Self-Styling Slotted Elements:** Compound components style their own `:host`; parents never pierce projected children.
5. **Root-Relative SCSS Imports:** With `stylePreprocessorOptions.includePaths: ["apps/web/src"]`, import `@use 'theme/mixins';` and `@use 'theme/placeholders';` instead of `../../../../theme/...` traversal.
6. **`ViewEncapsulation.None` requires a documented exception:** The only sanctioned use is `app-step-mention-input` — its `contenteditable` surface hosts mention spans created at runtime via `document.createElement`, which never receive emulated-scoping attributes, so scoped styles cannot reach them. Its entire stylesheet stays namespaced under the `app-step-mention-input` host selector so nothing leaks outward; any future `Encapsulation.None` must follow the same rule and be listed here.

---

## Typography & Spacing Tokens

- **Font sizes:** `apps/web/src/theme/_typography.scss` owns `--text-2xs` … `--text-3xl`, `text-*` mixins, and `.text-*` utilities; component styles reference `var(--text-*)` or utility classes.
- **`@ui/*` primitives** expose `--zen-<component>-font-size` with `--text-*` fallbacks (enforced by `.stylelintrc.json`); defaults live in `apps/web/src/theme/_zen-contracts.scss` and consumers switch sizes/variants via component inputs.
- **Spacing:** Use `--space-*` tokens (`_theme-vars.scss`) and `--kajet-bottom-nav-clearance` for fixed mobile bottom-nav clearance.

---

## Warm Paper Theme & `light-dark()`

- `apps/web/src/theme/_theme-vars.scss` sets `color-scheme: light dark` on `:root` and defines semantic tokens via CSS `light-dark(lightValue, darkValue)`.
- `html[data-theme='light']` and `html[data-theme='dark']` (plus `.dark`) lock `color-scheme`, updated synchronously before first paint by the inline `<script>` in `apps/web/src/index.html` and reactively by `ThemeService` (with View Transitions API radial animation when `prefers-reduced-motion` is not set).
- Light tokens use Kajet's warm paper palette (`--background: #faf8f4`, `--card: #ffffff`, `--primary: #c85a32`, `--sage: #3d6b52`, `--foreground: #2b2622`) paired with warm-ink dark counterparts (`#1c1b18`, `#25231f`, `#e07852`, `#6fa887`, `#f2ede4`).

---

## The Parents Test Requirements

> **Scope:** Applies to `Simple Mode` and shared parent-facing UI — things parents actually see and tap. **`Macro Mode`-only UI** (for example `MacroFooter` and its slim bands, nutrition bars, or `Lighter Swap` over-goal triggers) is **not** subject to Parents Test touch-target or label audits.

- **Minimum `40px` (`2.5rem`) touch targets** on interactive controls (`button[zen-button]` default height, `zen-chip[size="md"]`, `zen-input`, `zen-select`, switches; Cooking Mode primary actions may opt into `48px` / `3rem` via `size="lg"`). Opt-in prototype tiers: Cooking Mode footer action-bar buttons `54px` (the `.action-bar` theme contract re-declares `--zen-button-height` on the nav), Kartka CTAs `56px` (`size="xl"`), portion steppers `44px` (`.compact-controls`), and Shopping List row chevrons `32px` (`.row-chevron`, the row name button carries the check tap target). `zen-chip[size="sm"]` (`1.75rem`) is an explicit compact exception.
- **Explicit text labels alongside icons** on navigation, toolbars, and primary actions. Exception: card-level overflow triggers (`⋮` menu button) and compact icon-only row actions (Quick Kcal rows, Shopping List row actions such as the merged-sources chevron) may omit visible text when given a translated `aria-label`.
- **Button/menu alternatives for every gesture** (never rely on swipe-only or hover-only interactions).
- **Vendored Icons:** Import icons exclusively from `@ui/icon/icons` (`lucide-static/icons/*.svg` re-exported in PascalCase, enforced by ESLint).

---

## UI Reference Prototypes & Screenshots (`docs/reference/`, gitignored)

`docs/reference/` is listed in `.gitignore` so git-aware search tools skip it by default. When implementing or auditing UI screens, list `docs/reference/` and `docs/reference/screenshots/` directly (when present locally):

| Path                                         | Scope                                                                                                    |
| :------------------------------------------- | :------------------------------------------------------------------------------------------------------- |
| `docs/reference/prototype.tsx`               | Canonical for weekly meal planner, dual-portion cards, compound meals, Quick Kcal, and `MacroFooter`.    |
| `docs/reference/prototype-recipes.tsx`       | Canonical for Cookbook list, "Kartka z Kajetu" detail card, and full Recipe Editor.                      |
| `docs/reference/prototype-cooking-mode.tsx`  | Canonical for Cooking Mode (`/cook/:id`), timers, and step dependencies.                                 |
| `docs/reference/screenshots/`                | Reference PNG captures of the prototype UI for visual-parity checks (e.g. planner cards, empty slots).   |
| `docs/reference/kajet_rodzinny_zeszyt_*.tsx` | Byte-identical copy of `prototype-recipes.tsx` (contains only a placeholder planner — not for Slice 4+). |

Before opening a UI PR, verify live rendered parity against the relevant prototype and screenshots at both **390px** (mobile) and **1440px** (desktop).
