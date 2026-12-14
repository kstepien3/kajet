# Styling Architecture & Parents Test Theme

## Core Principles

1. **Ban `::ng-deep`:** Never use `::ng-deep`, `/deep/`, or `>>>`. Enforced by `.stylelintrc.json` (`selector-pseudo-element-disallowed-list`).
2. **All Shared UI in `@ui/*`:** Generic primitives live in `apps/web/src/app/shared/ui/`. Features must not write raw ad-hoc buttons, inputs, or duplicate form controls.
3. **Customize via CSS Custom Properties:** Expose `--zen-<component>-*` / `--kajet-*` tokens on `:host` with theme token fallbacks; consumers customize via variables on the component selector.
4. **Self-Styling Slotted Elements:** Compound components style their own `:host`; parents never pierce projected children.
5. **Namespaced SCSS & Root-Relative Imports:** Never use `@use '...' as *` (`scss/at-use-no-unnamespaced: true`) or `../../../../theme/...` traversal. With `stylePreprocessorOptions.includePaths: ["apps/web/src"]`, import `@use 'theme/mixins';` and `@use 'theme/placeholders';`.
6. **`ViewEncapsulation.None` requires a documented exception:** The only sanctioned use is `app-step-mention-input` — its `contenteditable` surface hosts mention spans created at runtime via `document.createElement`, which never receive emulated-scoping attributes, so scoped styles cannot reach them. Its entire stylesheet stays namespaced under the `app-step-mention-input` host selector so nothing leaks outward; any future `Encapsulation.None` must follow the same rule and be listed here.

---

## Typography & Spacing Tokens

- **Font sizes:** `apps/web/src/theme/_typography.scss` owns the canonical scale (`$text-scale` → `--text-2xs` … `--text-3xl` on `:root`), the `text-*` mixins (size + line-height), and the `.text-*` utilities emitted from `_utilities.scss`. Component and feature styles must reference `var(--text-*)` (or the utility classes) — never raw `rem`/`px`/`em` values.
- **`@ui/*` primitives** keep the `--zen-<component>-font-size` contract (principle 3): their defaults must reference `--text-*` tokens, and consumers customize by overriding the token on the component selector.
- **Spacing:** padding/margin/gap use the `--space-*` scale defined in `_theme-vars.scss`; the fixed mobile bottom-nav clearance is `--kajet-bottom-nav-clearance`.
- **Enforced by stylelint:** `declaration-property-value-disallowed-list` rejects raw `rem`/`px`/`em` values on `font-size`, `padding*`, `margin*`, and `gap` (incl. logical/individual variants) outside `apps/web/src/theme/`; run `nx run web:stylelint`.

---

## Warm Paper Theme & `light-dark()`

- `apps/web/src/theme/_theme-vars.scss` sets `color-scheme: light dark` on `:root` and defines semantic tokens via CSS `light-dark(lightValue, darkValue)`.
- `html[data-theme='light']` and `html[data-theme='dark']` (plus `.dark`) lock `color-scheme`, updated synchronously before first paint by the inline `<script>` in `apps/web/src/index.html` and reactively by `ThemeService` (with View Transitions API radial animation when `prefers-reduced-motion` is not set).
- Light tokens use Kajet's warm paper palette (`--background: #faf8f4`, `--card: #ffffff`, `--primary: #c85a32`, `--sage: #3d6b52`, `--foreground: #2b2622`) paired with warm-ink dark counterparts (`#1c1b18`, `#25231f`, `#e07852`, `#6fa887`, `#f2ede4`).

---

## The Parents Test Requirements

- **Minimum `48px` (`3rem`) touch targets** on interactive controls (`button[zen-button]` default height, `zen-chip[size="md"]`, `zen-input`, `zen-select`, switches, steppers, and Cooking Mode actions). Compact filter pills (`app-meal-slot-picker` at `40px` / `2.5rem`) and `zen-chip[size="sm"]` (`1.75rem`) are explicit prototype-aligned exceptions.
- **Explicit text labels alongside icons** on navigation, toolbars, and primary actions.
- **Button/menu alternatives for every gesture** (never rely on swipe-only or hover-only interactions).
- **Vendored Icons:** Import icons exclusively from `@ui/icon/icons` (`lucide-static/icons/*.svg` re-exported in PascalCase). Direct `lucide-static` imports outside `icons.ts` are blocked by ESLint.
