# Testing Guide (Vitest, Supertest & Playwright)

Test observable behavior, public contracts, and HTTP boundaries over internal implementation details.

## 1. Testing Pyramid

| Layer         | Tooling                                    | Scope                                                                                                        |
| :------------ | :----------------------------------------- | :----------------------------------------------------------------------------------------------------------- |
| **Unit**      | **Vitest**                                 | Pure domain logic (`@kajet/nutrition-engine`, `@kajet/shared-contracts`), pipes, guards, stores, services.   |
| **Component** | **Vitest + TestBed + CDK Harnesses**       | Standalone Angular components, signal inputs/outputs, DOM rendering (`HttpTestingController` at boundary).   |
| **API E2E**   | **Vitest + `@nestjs/testing` + Supertest** | Full NestJS HTTP lifecycle (`apps/api-e2e`), `ZodValidationPipe`, serialization, auth guards, error filters. |
| **Web E2E**   | **Playwright (`apps/web-e2e`, Chromium)**  | Critical multi-page user journeys, `Simple Mode` / `Macro Mode`, Cooking Mode wake/timer flows, a11y.        |

---

## 2. Universal Vitest Rules (Web, API & Libs)

- **Globals & Imports:** Vitest globals (`describe`, `it`, `expect`, `vi`, `beforeAll`, `afterAll`) are configured via `vitest/globals`; explicit imports from `'vitest'` (including `vi` or type imports like `Mock`) are also permitted to match existing specs.
- **Universal `setup()` Factory:** Use a local `setup()` (or `async setup()`) factory inside each `describe` block instead of mutable `beforeEach`/`let` state.
- **Zero Comment Clutter:** Omit `// Arrange`, `// Act`, `// Assert`, `// Given`, `// When`, `// Then`, and step narration; separate logical phases with single blank lines.
- **No Private Escape Hatches:** Test public APIs, signals, and rendered DOM; avoid `(instance as any).privateMethod()`.
- **Naming:** Phrase cases as `it('should <behavior>')` (prefer `when <condition>` for conditional behavior).

---

## 3. Angular + Vitest (`apps/web`)

- **Zoneless & Signals:** Include `provideZonelessChangeDetection()` (default via `apps/web/src/test-providers.ts`), assert `signal()` / `computed()` synchronously, flush side effects with `TestBed.flushEffects()`, and execute `toSignal()` / `inject()` helpers inside `TestBed.runInInjectionContext(() => ...)`.
- **Component Inputs & Rendering:** Set inputs via `fixture.componentRef.setInput('key', value)` followed by `await fixture.whenStable()`. Never use `NO_ERRORS_SCHEMA` or `CUSTOM_ELEMENTS_SCHEMA`.
- **Test Helpers:** Use `createMockUserProfile()` from `@/core/testing`; global `en`/`pl` translations from `apps/web/public/i18n/` and `provideZonelessChangeDetection()` are wired via `apps/web/src/test-providers.ts`.
- **HTTP Boundary:** Keep feature services/stores real in component tests; stub HTTP with `provideHttpClientTesting()` and `HttpTestingController`.
- **Shared jsdom Environment:** Web specs share one jsdom environment (the unit-test runner's `isolate` defaults to `false`), so anything a spec persists — `localStorage` session keys included — must be removed in `afterEach`, not only cleared at the top of `setup()`; likewise, a spec that reads a global another spec may have set (`history.state` launch inputs, for example) must reset it in `setup()`, or the last test of one file leaks into the first test of the next.

---

## 4. NestJS + Vitest + Supertest (`apps/api` & `apps/api-e2e`)

- **Unit vs Integration:** Instantiate services/guards directly (`new RecipesService(mockPrisma)`) for pure unit tests; use `Test.createTestingModule()` for module slices and DB constraints.
- **Production Parity in E2E:** Mount the exact global `ZodValidationPipe`, `ClassSerializerInterceptor`, and `HttpExceptionFilter` on `INestApplication` inside `setup()`.
- **Isolated E2E Database:** Both `apps/api-e2e` and `apps/web-e2e` target the dedicated `kajet_e2e` database via `scripts/ensure-e2e-db.mjs` (`ensureE2EDatabase` + `syncE2ESchema`) so local dev data is never polluted.
- **Cleanup:** Always return and invoke `cleanup: () => app.close()` inside `try ... finally` so DB pools and Vitest workers exit cleanly.
- **Auth in E2E:** Authenticate with real signed test JWTs returned from `setup()` rather than disabling guards globally.

---

## 5. Playwright E2E (`apps/web-e2e`)

- **Browser & Isolation:** Run against Chromium (`reuseExistingServer: false`, `fullyParallel: true`, `forbidOnly: !!process.env['CI']`, `trace: 'on-first-retry'`).
- **Full-Stack Server:** `scripts/start-e2e-server.mjs` boots the built NestJS API (`dist/apps/api/main.js`) serving `dist/apps/web/browser` on one port (`WEB_DIST_PATH`) and awaits `/api/health` against `kajet_e2e`.
- **Hybrid Backend Strategy & Fixtures:**
  - Core user journeys run against the real NestJS API and PostgreSQL `kajet_e2e` database using fixtures from `apps/web-e2e/src/helpers/e2e-fixtures.ts` (`seededMember`, `signedInMember`, `trackEmail`), which create per-test unique users and guarantee DB teardown via `apps/web-e2e/src/helpers/e2e-db.ts` even when a test fails mid-way.
  - Reserve `await page.route(...)` (registered before navigation) for simulated API error states and external third-party provider stubs (AI imports, Open Food Facts, USDA).
- **Hybrid Locator Hierarchy:**
  1. `page.getByRole()`, `page.getByLabel()`, `page.getByPlaceholder()` for standard accessible controls.
  2. `page.getByTestId('<feature>-<element>')` (kebab-case) for custom interactive surfaces (e.g., Cooking Mode timers, portion steppers).
  3. `page.getByText()` for exact non-interactive copy.
  - Ban CSS class/structure selectors (`.btn > span`) and XPath.
- **Zero Arbitrary Waits:** `page.waitForTimeout()` is banned; rely on web-first assertions (`await expect(locator).toBeVisible()`, `toHaveURL()`, `toHaveText()`).
- **POMs:** Keep locators and user actions in Page Object Models (`*.page.ts`) and keep `expect()` assertions in `*.spec.ts`.
- **Prove Real Runs Over Cache Replays:** An nx tail like `N tasks: N succeeded` can mask a **cached replay** of an earlier run — nx hides task stdout on success. When an E2E/verification result is load-bearing, prove the real run (`pnpm e2e:web --skip-nx-cache`, or `npx playwright test --reporter=list` directly) and cite the recorded nx terminal output (tests run, count, duration). Even with `--skip-nx-cache`, `nx run-many`/`nx run` print only the summary — add `--output-style=static` whenever the gate must cite verbatim per-test lines (e.g., Playwright's `Running N tests` / `N passed`).
