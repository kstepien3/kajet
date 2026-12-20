# Frontend Feature Architecture (`apps/web`)

## Directory Layout (`apps/web/src/app/`)

- `core/`: Global config, `ThemeService`, `LocalStorageService`, `TranslocoHttpLoader`, `signalStoreDevtools`, interceptors, initializers, auth store/guards, test mocks (`@/*`).
- `shared/ui/`: Tier 1 domain-agnostic design system primitives (`@ui/*`, `zen-` prefix). No core service injections or domain knowledge.
- `shared/layouts/`: Tier 2 dumb layout shells and navigation structures (`@shared/layouts/*`).
- `shared/components/`: Tier 3 cross-cutting Kajet domain components shared across multiple features (`@shared/components/*`, e.g., `Simple Mode` / `Macro Mode` indicators, `Member` avatar badges).
- `shared/forms/`: Signal Forms infrastructure shared across features (`applyZodSchema`, `withTranslatedSchema`) that binds `@kajet/shared-contracts` Zod schemas to form validation and control metadata.
- `features/`: Tier 4 vertical slices (`@/features/<feature>`).

---

## Angular & State Conventions

- **Standalone & Zoneless:** Omit `standalone: true` and `ChangeDetectionStrategy.OnPush` (both default in Angular v22). Use `provideZonelessChangeDetection()`.
- **Signals & Effects:** Use `input()`, `model()`, `output()`, `computed()`, `signal()`, constructor `effect()`, `afterNextRender()`, and `DestroyRef.onDestroy(...)` (lifecycle hooks are banned by ESLint). Declare host bindings in the `@Component`/`@Directive` `host` property.
- **Services & Dialogs:** Use `@Service()` for root-provided services (`@angular-eslint/prefer-service-decorator`). Pass `ZenDialogService` parameters via typed `options.inputs` paired with `input()` / `input.required()` on the dialog component.
- **Forms:** Use Signal Forms (`@angular/forms/signals`: `form()`, `[formRoot]`, `[formField]`). For forms backed by `@kajet/shared-contracts` Zod schemas, call `applyZodSchema` to wire validation and control metadata in one place; use `required()` / `min()` / `max()` for bespoke, non-contract fields.
- **State Management:** Use `@ngrx/signals` `signalStore` with `withState`, `withComputed`, `withMethods` (`rxMethod` + `tapResponse`), and call `signalStoreDevtools('<StoreName>', store)` inside `withHooks({ onInit })`.
- **Templates:** Use native `@if`, `@for (...; track ...)`, `@switch`, `[class]`, `[style]`, `NgOptimizedImage`, and `AsyncPipe`. Never add `<!-- eslint-disable-next-line -->` in HTML templates.
- **TypeScript:** Use `#field` ECMAScript private fields over `private` in frontend classes; use `unknown` instead of `any` and avoid `as` assertions in production code. Exception: Angular view queries (`viewChildren`, `viewChild`, etc.) reject ES private fields (NG1053) — declare those `private`/`protected` with a short comment explaining why.
- **Co-located Types:** Non-trivial local interfaces and type aliases live in a sibling `<name>.types.ts` next to the module that consumes them (enforced repo-wide by the `kajetShared/max-local-types` ESLint rule), keeping component and service files focused on logic.

---

## Vertical Feature Layout & Routing

A feature root (`apps/web/src/app/features/<feature>/`) contains:

- `<feature>.ts` / `.html` / `.scss` / `.spec.ts` (shell component for single-view features)
- `<feature>.paths.ts` exporting `const enum <Feature>Paths`
- `<feature>.routes.ts` (for multi-view features or guards)
- `index.ts` public barrel (cross-feature runtime import entrypoint)
- Subdirectories as needed: `views/`, `components/`, `services/`, `store/`, `models/`, `guards/`

Always lazy-load features via `loadComponent` or `loadChildren`. In `app.routes.ts`, `layout/*.constants.ts`, and `core/`, import `<Feature>Paths` directly from `@/features/<feature>/<feature>.paths` (enforced by ESLint) so feature barrels never pull page components into the eager bundle.

---

## i18n (`@jsverse/transloco`)

- Supported languages: `en` (default) and `pl`, stored in `apps/web/public/i18n/{en,pl}.json` using nested `UPPER_SNAKE` keys (`THEME.LIGHT`).
- Keep templates free of hardcoded user-facing copy; run `pnpm run i18n:extract` / `pnpm run i18n:find` when adding keys.
- `@kajet/nutrition-engine` stays i18n-agnostic: pass translated unit maps (`unitLabels`) into formatters such as `formatConvertedEatAmount` and `parseStepTextSegments` rather than slicing default suffixes.
