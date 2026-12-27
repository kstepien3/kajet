---
status: accepted
---

# 0006: In-App `@ui/*` Primitives and Adaptive Warm Paper Theme

Reusable UI primitives (`@ui/*` via `@ng-zen/cli`), layouts (`@shared/layouts/*`), and domain components (`@shared/components/*`) live inside `apps/web/src/app/shared/` rather than a separate Nx `libs/ui` package, keeping the monorepo's only framework-agnostic export focused on `@kajet/nutrition-engine` for the external SSR landing page. The theme uses native CSS `light-dark()` with `html[data-theme='light'|'dark']` and warm paper tokens (`#FAF8F4` light / warm dark counterparts, terracotta `#C85A32`, sage `#3D6B52`), while overriding `@ui/*` defaults to enforce `>= 40px` touch targets for Kajet's Parents Test on `Simple Mode` and shared parent-facing controls (`Macro Mode`-only surfaces such as `MacroFooter` are exempt).
