# Kajet Product Roadmap — Vertical Slices

> **Source of Truth Hierarchy:** `GLOSSARY.md`, `AGENTS.md`, `docs/adr/*`, `docs/architecture/*`, and `apps/api/prisma/schema.prisma` win over mock data or React patterns in `docs/reference/prototype.tsx` and `docs/reference/prototype-recipes.tsx`. The prototypes define validated UX flows, visual hierarchy, and kitchen ergonomics only (`prototype-recipes.tsx` is authoritative for Cookbook list, "Kartka z Kajetu" detail card, and full Recipe Editor).

---

## Architecture & Stack Baseline

- **Frontend (`apps/web`):** Angular v22 standalone components (`OnPush`, zoneless), Signals + `@ngrx/signals` `signalStore`, Angular Signal Forms (`@angular/forms/signals`, standardized via `applyZodSchema` / `withTranslatedSchema` for both flat and nested/array schemas), SCSS + CSS `light-dark()` warm paper tokens (`apps/web/src/theme/_theme-vars.scss`), `@ui/*` primitives (`zen-` prefix, `>= 40px` Parents Test touch targets per `docs/architecture/styling.md`), `@jsverse/transloco` (`en` default, `pl`), PWA (`@angular/service-worker`), **no SSR**.
- **Backend (`apps/api`):** NestJS modular monolith (`@core/*`, `@modules/*`, isolated `src/cloud/`), Prisma ORM v7 + PostgreSQL, Zod v4 via `nestjs-zod` (`ZodValidationPipe`, `ZodSerializerInterceptor`, `cleanupOpenApiDoc`), BullMQ + Redis (async `ImportJob`), WebSockets (household shopping sync & import progress), `@nestjs/serve-static` for single-container production serving.
- **Publishable / Shared Libraries (`libs/`):**
  - `@kajet/shared-contracts` (`libs/shared-contracts`): Zod v4 schemas for HTTP DTOs, JSONB payloads, and AI import outputs.
  - `@kajet/nutrition-engine` (`libs/nutrition-engine`): Pure ESM TypeScript, zero framework or Node dependencies (SSR-safe for external landing-page consumption).

---

## Schema, Contract & ADR Gaps Flagged from Prototype Analysis

Before implementing each slice, resolve or explicitly decide on the following deltas between `docs/reference/prototype.tsx` and the current `schema.prisma` / `@kajet/shared-contracts` / ADRs:

| #       | Area                                                             | Prototype UX Behavior                                                                                                                                                                                                           | Current Schema / Contract Gap                                                                                                                                                                                                                                               | Recommended Resolution                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| :------ | :--------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **G1**  | **Default `AppMode`**                                            | Prototype defaults `showMacros = true`.                                                                                                                                                                                         | `GLOSSARY.md` and `schema.prisma` (`User.appMode`) default to `simple` (`Simple Mode`).                                                                                                                                                                                     | **Docs win:** Keep `simple` as the default for new users; expose the 1-tap `Macro Mode` toggle in header/sidebar/profile.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **G2**  | **PostgreSQL Invariants (`ADR-0002`, `ADR-0004`)**               | Prototype has no DB layer.                                                                                                                                                                                                      | `schema.prisma` lacks the PostgreSQL `CHECK` constraint (`NOT (source_type = 'imported' AND is_public = true)`) and partial unique index on `shopping_list_items (household_id, plan_week_start, aggregation_key) WHERE is_manual = false AND aggregation_key IS NOT NULL`. | **Approved (Slice 1A):** Apply via idempotent SQL setup script during pre-MVP `pnpm db:push` workflow, and fold into the clean `0_init` migration before the first Docker release.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **G3**  | **`Recipe` Metadata, Equipment, Tags & Attribution**             | `prototype.tsx` & `prototype-recipes.tsx` carry `defaultCategory`/`mealType`, `image`, `isTrayRecipe`/`piecesPerTray`, `tags`, canonical `equipmentIds` (`patelnia`, `garnek`, etc.), `sourcePlatform`, `sourceName`, `author`. | `Recipe` model & `CreateRecipeSchema` lack `defaultSlot`, `imageUrl`, `tags`, source-attribution fields, and typed `EquipmentType` enum; `UnitConversionsSchema` lacks tray/piece display metadata.                                                                         | **Approved (Slice 2, revised in Slice 2a):** Add `defaultSlot` (`MealSlot?` — 4 canonical slots; dessert represented via `#dessert` tag), `imageUrl`, `tags` (`String[]`), and replace `equipment: String[]` with typed `EquipmentType[]` (`pan`, `pot`, `oven`, `blender`, `baking_sheet`, `air_fryer`, `food_processor`, `knife_board`, `bowl`). Represent tray/piece yields solely via `unitConversions` (`piecesPerPortion` / `gramsPerPiece`) + `yieldLabel` (no separate `isTrayRecipe` / `piecesPerTray` booleans). **Attribution revision (Slice 2a):** no platform categorization — drop `sourcePlatform` / `RecipeSourcePlatform` and `sourceName` entirely; keep a minimal model of `sourceUrl`, `sourceAuthor`, and `sourceAuthorUrl` (all independently optional). Platform detection stays transient inside the AI import pipeline and is never persisted. **Slot-model revision (Slice 2c):** `defaultSlot` (`MealSlot?`) becomes `defaultSlots` (`MealSlot[]`, default `[]`) — a recipe can legitimately belong to several slots (e.g. a soup served as both lunch and dinner); the editor offers multi-select slot chips and the cookbook renders one badge per selected slot. |
| **G4**  | **Micro-Step `label` & `dependsOnStepId`**                       | Prototype uses `step.label` in `"Step X of N: <label>"`, top-bar timer pills, and dependency warnings; prototype links via array index (`dependsOnStepIndex`).                                                                  | `RecipeMicroStepSchema` has `id`, `order`, `instruction`, `timerSeconds`, `isBackground`, `dependsOnStepId`, `ingredientIds` — **missing `label`**.                                                                                                                         | Keep `dependsOnStepId` (safer on reorder than array index) and add `label` (max 80 chars, optional with fallback) to `RecipeMicroStepSchema` in **Slice 2**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **G5**  | **Ingredient `isStaple`**                                        | Prototype marks pantry items (`isStaple: true`) inside recipe ingredients so shopping aggregation routes them to the `PantryStaple` section.                                                                                    | `RecipeIngredientSchema` has `optional`, not `isStaple`. `ADR-0004` matches `PantryStaple` by `productId` then normalized lowercase name.                                                                                                                                   | Support both: match against household `PantryStaple` records per `ADR-0004`, and optionally add `isStaple` hint on `RecipeIngredientSchema` in **Slice 2 / 6** to auto-seed staples.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **G6**  | **Unit Conversion Semantics (`eatPortions` vs. `cookPortions`)** | Prototype stores `eatPortions` normalized to base servings and multiplies by `conv.factor` for display (causing `0.25` / `0.125` fractions).                                                                                    | `libs/nutrition-engine` (`resolveEatPortionMultiplier`) and `MealPlanEntry` treat `eatPortions` as the actual quantity _in_ `eatUnit` (`portion`, `piece`, `g`, `ml`).                                                                                                      | **Engine/Schema win:** Store `eatPortions` directly in `eatUnit` (e.g., `2` + `piece`, `320` + `g`) and step cleanly per unit (`0.5` for `portion`, `1` for `piece`, `25`/`50` for `g`/`ml`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **G7**  | **Compound Meal Persistence**                                    | Prototype has `title`, `emoji`, `image`, and `aisle` on `subItems`, scaling `subItems` by `cookPortions` for shopping.                                                                                                          | `MealPlanEntry` has `quickKcalLabel` and `components` JSONB, no `compoundTitle`; `CompoundMealComponentSchema` lacks `aisle` and `recipeId`-backed cooking behavior.                                                                                                        | Add `customLabel` (or `compoundTitle`) on `MealPlanEntry` and optional `aisle` on `CompoundMealComponentSchema` in **Slice 4**; define Cooking Mode behavior for recipe-backed components.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **G8**  | **Canonical `SupermarketAisle` & Collapsed Pantry**              | Prototype groups into 4 Polish aisles and defaults `pantryOpen = true`.                                                                                                                                                         | `SupermarketAisle` has 10 canonical enum values; `GLOSSARY.md` specifies `PantryStaple` is a **collapsed** check-at-home section.                                                                                                                                           | **Approved (Docs/Schema win):** Keep all 10 `SupermarketAisle` values in contracts/DB (localized `en`/`pl`), hide empty aisles in the Shopping List UI, and default Pantry section to collapsed (`false`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **G9**  | **`PantryStaple` Quantity & Re-Add**                             | Prototype removes staple from Pantry and adds `{ amount, unit }` to shopping list.                                                                                                                                              | `PantryStaple` model has `isLow` and `lastBoughtAt`, no `defaultQuantity` / `defaultUnit`.                                                                                                                                                                                  | **Approved (Slice 6):** Add optional `defaultQuantity` / `defaultUnit` on `PantryStaple` (default `1 pcs`); mark `isLow = true` + create manual `ShoppingListItem` instead of deleting the staple.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **G10** | **Quick Kcal Saved Products**                                    | Prototype saves Quick Kcal (`250 kcal`) per serving into `savedQuickProducts`.                                                                                                                                                  | `Product` stores macros per `100g`/`100ml` (`kcalPer100`, etc.) + `gramsPerPiece`.                                                                                                                                                                                          | **Approved (Slice 4):** Map Quick Kcal saved as `Product` (`source: personal`, `defaultUnit: pcs`, `gramsPerPiece: 100`) so `per100 === perServing`, and render piece-based servings cleanly in UI rather than raw `100 g`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **G11** | **Shopping List Member Avatars & External Share**                | Prototype derives `owners` from `cookPortions` (`> 1` -> `['ty', 'an']`) and has a Copy-Link / WhatsApp share modal.                                                                                                            | `ADR-0004` populates `memberIds` from real `MealPlanEntry.userId` rows across Household Members; anonymous public share links (`shareToken`) are not in `schema.prisma`.                                                                                                    | **Approved:** Use real `MealPlanEntry.userId` for `memberIds` (`ADR-0004`). In **Slice 6**, deliver live Household WebSocket sync + plain-text / Web Share export; defer anonymous public shopping share links to **Phase 2 (Slice 8)**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **G12** | **AI Import Files, Multi-Entry PDF Plans & BYOK/Ollama**         | Prototype mocks Link/PDF/Photo with timeouts and `(Demo)` buttons.                                                                                                                                                              | `ImportJob` lacks file/MIME metadata, multi-recipe/plan result links (`resultSummary`), and user/server AI provider config (BYOK / Ollama).                                                                                                                                 | Extend `ImportJob` (`sourceMimeType`, `resultSummary` JSONB) and add `UserAiConfig` (or encrypted user settings + env defaults for Ollama/BYOK) in **Slice 7**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

---

## MVP Core Slices (Ordered)

### Slice 1: Identity, Default Household, App Shell & The Parents Test Foundation

**Goal:** Deliver a working authenticated shell where a user can sign up / sign in, automatically receive a default 1-member `Household` (`ADR-0004`), navigate the warm-paper responsive layout (`>= 40px` touch targets), switch between `Simple Mode` (default) and `Macro Mode`, configure theme/language/units/daily goals, and have PostgreSQL constraints initialized.

#### 1. User Story & Acceptance Criteria

- **Story:** As a family member or parent, I want to register, sign in, and immediately use a calm, readable Kajet shell in my preferred language (`en`/`pl`), theme (`light`/`dark`/`system`), and mode (`Simple Mode` by default or `Macro Mode`) so my kitchen workspace is personal and accessible.
- **Acceptance Criteria:**
  1. Signing up creates a `User` (`appMode: 'simple'`, `language`, `unitSystem`), automatically creates a personal 1-member `Household` (`role: 'owner'`), and sets `User.activeHouseholdId` in one atomic transaction (`ADR-0004`).
  2. Signing in issues an HTTP-only session cookie (and Bearer JWT support for API/Swagger/E2E) and loads `/api/users/me` with active household metadata.
  3. Desktop renders the fixed left sidebar (`KajetLogo` SVG, nav items for `Meal Plan`, `Recipes`, `Shopping List`, `Profile`, primary `+ Add Recipe` CTA, and `Macro Mode` toggle). Mobile (`< 768px`) renders the sticky top bar (Logo + `Macro Mode` pill) and 5-slot bottom bar (`Plan`, `Recipes`, `+ Add`, `Shopping`, `Profile`).
  4. All interactive controls (nav links, buttons, inputs, selects, switches) meet `>= 40px` (`2.5rem`) touch targets and have explicit text labels alongside icons (`@ui/icon`).
  5. Toggling `Simple Mode` vs. `Macro Mode` persists to `PATCH /api/users/me` and hides/shows macro goal inputs in Profile (and downstream macro UI in later slices).
  6. Profile allows updating `displayName`, `initials`, `language` (`en`/`pl`), `unitSystem` (`metric`/`imperial`), `theme` (`light`/`dark`/`system`), `appMode`, and `dailyKcalGoal` / `dailyProteinGoal` / `dailyCarbsGoal` / `dailyFatGoal`.

#### 2. Scope Across Nx Projects

- **`libs/shared-contracts`:** Add `auth.ts` (`RegisterSchema`, `LoginSchema`, `AuthUserSchema`) and `user.ts` (`UpdateUserPreferencesSchema`, `UserProfileSchema`, `HouseholdSummarySchema`).
- **`libs/nutrition-engine`:** No changes needed in Slice 1 (already pure ESM).
- **`apps/api`:**
  - Add `AuthModule` (`/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `JwtAuthGuard`, `@CurrentUser()` decorator).
  - Add `UsersModule` (`GET /api/users/me`, `PATCH /api/users/me`).
  - Add `db:constraints` SQL script (and verification test) enforcing the `ADR-0002` `recipes` `CHECK` constraint and `ADR-0004` `shopping_list_items` partial unique index.
- **`apps/web`:**
  - Build core `@ui/*` primitives (`zen-button`, `zen-input`, `zen-select`, `zen-switch`, `zen-card`, `zen-dialog`, `zen-badge`, `zen-toast`) using CSS custom properties and `>= 40px` touch targets (`apps/web/src/theme/`).
  - Build `@shared/layouts/app-shell` (desktop sidebar + mobile header/bottom nav + toast host) and `AuthStore` (`@ngrx/signals`) + `authGuard` + HTTP credentials interceptor.
  - Build `features/auth/` (Login / Register views using Signal Forms) and `features/profile/` (Simple Mode switch, Macro Goals form, Theme/Language/Unit System selectors, active Household summary badge).
  - Populate `en.json` and `pl.json` keys and run `pnpm run i18n:extract`.

#### 3. Edge Cases & Prototype Gaps

- **G1 Resolution:** Prototype defaults `showMacros = true`; Slice 1 enforces `appMode = 'simple'` by default (`GLOSSARY.md` & `schema.prisma`).
- Unauthenticated deep links redirect cleanly to `/auth/login` and preserve return URL.
- `initials` auto-derived from `displayName` if omitted, capped at 4 chars (`@db.VarChar(4)`).
- Password hashing uses Node `crypto.scrypt` or `argon2`/`bcrypt` with zero `as` casts and constant-time comparison.

#### 4. Definition of Done

- Unit tests: `AuthService`, `UsersService`, `AuthStore`, `@ui/*` button/switch/dialog touch-target & host tests (Vitest).
- API E2E (`apps/api-e2e`): Register -> atomic `Household` creation + `activeHouseholdId` check -> Login -> `PATCH /api/users/me` -> 401 on unauthenticated request.
- Web E2E (`apps/web-e2e`): Register, toggle `Simple Mode` / `Macro Mode`, switch `pl` <-> `en` and `light` <-> `dark`, reload persistence check.
- `pnpm lint`, `pnpm stylelint`, `pnpm typecheck`, `pnpm test` pass cleanly.

---

### Slice 2: Cookbook ("Kartka z Kajetu") — Recipes CRUD, Unit Scaling & Private Imported Lock

**Goal:** Deliver the personal Cookbook (`Twój Kajet`) grounded in `docs/reference/prototype-recipes.tsx`: recipe browsing/search/filtering by `MealSlot` and `tags`, dedicated **"Kartka z Kajetu"** detail route (`/recipes/:id`) with `0.5` scaling + `<select>` unit converter + visual SVG kitchen equipment + attribution + safe PDF export (`GET /api/recipes/:id/pdf`) / source-URL sharing, full Recipe Editor (`/recipes/new`, `/recipes/:id/edit`) built with nested Angular Signal Forms, and strict private-only enforcement for `imported` recipes (`ADR-0002`).

#### 1. User Story & Acceptance Criteria

- **Story:** As a home cook, I want to save family or privately imported recipes, browse and filter my cookbook by meal slot and tags, view a "Kartka z Kajetu" card with dynamic portion/unit scaling (`0.5` steps, `por. / pcs / g / ml`), print clean recipe cards with attribution, and trust that imported recipes stay strictly private.
- **Acceptance Criteria:**
  1. Cookbook grid (`/recipes`) lists the user's recipes with live search by title/ingredient/tag, `MealSlot` filter pills, tag filter chips, `RecipePhoto` (image URL with `/images/recipe-placeholder.jpeg` fallback when missing or broken, and an icon fallback if the placeholder fails), one badge per selected `defaultSlots` entry, total time, compact visual `EquipmentType` SVG icon row with tooltips, `Private (Imported)` lock icon, and (in `Macro Mode` only) per-portion `kcal`.
  2. Clicking a recipe opens **"Kartka z Kajetu"** (`/recipes/:id`) showing:
     - `RecipePhoto`, per-slot `MealSlot` badges, active & total time, clickable tag chips, and origin/attribution card (`Private (Imported)` + clickable `sourceUrl` + `sourceAuthor`/`sourceAuthorUrl` for `imported`; `Own recipe` + optional family `sourceAuthor` for `original`).
     - Visual **Needed Equipment** section rendering custom SVG icons + translated labels for `EquipmentType` items.
     - `0.5`-increment scaling stepper (`-` / `+`) and `<select>` unit converter (`por.`, `pcs`, `g`, `ml` when `unitConversions` metadata is defined; yield formatting via `unitConversions.yieldLabel` + `piecesPerPortion` when present).
     - Dynamically scaled ingredients list (with `Pantry` chip when `isStaple` is set) and ordered micro-steps preview (with step `label`).
     - Optional `Family Note` warm-amber callout card.
     - `Macro Mode` nutrition pill (`kcal`, `P`, `C`, `F`) respecting `perPortionMacrosOverride` or calculated from ingredients (omitting/showing `"not provided"` when incomplete); completely hidden in `Simple Mode`.
     - Safe MVP sharing actions (`ADR-0002` compliant, no public preview URL exposed): open/copy/share original `sourceUrl` (when present) and clean `pdfkit` PDF export (`GET /api/recipes/:id/pdf`) with source/author attribution footer.
  3. Users can create (`POST /api/recipes`), edit (`PATCH /api/recipes/:id`), and delete (`DELETE /api/recipes/:id`) their own recipes via dedicated Recipe Editor views (`/recipes/new`, `/recipes/:id/edit`, linked from `AddRecipeDialog`'s activated `Manual` tab and Kartka's `Edit` button), built exclusively with Angular Signal Forms + `@kajet/shared-contracts` via nested/array-capable `applyZodSchema` / `withTranslatedSchema`.
  4. Manual Editor supports multi-select `MealSlot` chips (`defaultSlots`), tag chips + suggested tags, visual `EquipmentType` grid selector, `original` vs `imported` origin switcher (capturing `sourceAuthor`, `sourceAuthorUrl`, `sourceUrl` when `imported`), optional `Macro Mode` per-portion macros override, structured ingredient rows (with `isStaple` + quick multi-line paste helper), and structured micro-step rows (with `label`, `timerSeconds`, `isBackground`, `dependsOnStepId`).
  5. Attempting to set `isPublic = true` when `sourceType === 'imported'` fails across Zod (`400`), `RecipesService` (`400`/`403`), and the PostgreSQL `CHECK` constraint (`ADR-0002`).

#### 2. Scope Across Nx Projects

- **`libs/shared-contracts`:**
  - Add `EquipmentTypeSchema` (`pan`, `pot`, `oven`, `blender`, `baking_sheet`, `air_fryer`, `food_processor`, `knife_board`, `bowl`). No platform schema — attribution is URL/author-based only (Slice 2a decision).
  - Update `recipe.ts` & `nutrition.ts`: add `defaultSlots` (`MealSlot[]`), `imageUrl`, `tags`, `equipment` (`z.array(EquipmentTypeSchema).default([])`), `sourceUrl`, `sourceAuthor`, `sourceAuthorUrl` to `CreateRecipeSchema`; keep `UnitConversionsSchema` (`yieldLabel`, `gramsPerPortion`, `gramsPerPiece`, `mlPerPortion`, `piecesPerPortion`) as the single source of truth for tray/piece yields; add `label` (`z.string().trim().min(1).max(80).optional()`) to `RecipeMicroStepSchema`; add `isStaple` (`z.boolean().default(false)`) to `RecipeIngredientSchema`; export `UpdateRecipeSchema`, `RecipeResponseSchema`, `RecipeListQuerySchema`, `RecipePdfQuerySchema`.
- **`libs/nutrition-engine`:**
  - Add `calculateRecipePerPortionMacros(ingredients, baseServings)` (using `macrosPer100` and unit-to-gram approximations when needed, returning `null` cleanly if macros are incomplete).
  - Add `formatConvertedEatAmount(amount, eatUnit, conversions)` and `getEatStepIncrement(eatUnit, conversions)` (pure TS, unit-tested).
- **`apps/api`:**
  - Add `EquipmentType`, `defaultSlots`, `imageUrl`, `tags`, `sourceUrl`, `sourceAuthor`, `sourceAuthorUrl` to `Recipe` in `schema.prisma` + run `pnpm db:push` & `pnpm db:constraints`.
  - Build `RecipesModule` (`GET /api/recipes`, `GET /api/recipes/:id`, `GET /api/recipes/:id/pdf` via `pdfkit`, `POST /api/recipes`, `PATCH /api/recipes/:id`, `DELETE /api/recipes/:id`), validating JSONB payloads (`ingredients`, `steps`, `unitConversions`, `perPortionMacrosOverride`) via Zod and writing via `toPrismaJson()`, computing `cachedPerPortionMacros`, supporting search/slot/tag filters, and enforcing ownership + `ADR-0002` guard.
- **`apps/web`:**
  - Extend `applyZodSchema` / `withTranslatedSchema` (`@shared/forms`) to recursively register control metadata and translated validation errors for nested objects and dynamic arrays (`applyEach`).
  - Build `@shared/components/recipe-photo` (lazy `<img>` with missing/`error` fallback to static `/images/recipe-placeholder.jpeg` and a secondary `UtensilsCrossedIcon` fallback; PDF export embeds the bundled square placeholder JPEG in `apps/api/src/assets/images/`), `@shared/components/macro-pill` (auto-hidden in `Simple Mode`), and `@shared/components/equipment-icon` (9 custom SVG kitchen equipment icons + translated labels).
  - Build `features/recipes/` (`RecipesStore`, `RecipesListPage`, `RecipeDetailPage` / "Kartka z Kajetu" with PDF download/Web Share export, `RecipeEditorPage` for Manual Create/Edit, and activate `Manual` tab navigation in `AddRecipeDialog`).

#### 3. Edge Cases & Prototype Gaps

- **G3, G4, G5, G6 Resolutions:** Missing `Recipe` display/tag/equipment/attribution fields, micro-step `label`, ingredient `isStaple`, and direct `eatUnit` storage are resolved here.
- `prototype-recipes.tsx` lists 5 meal types (including `Deser`), whereas `GLOSSARY.md` & `schema.prisma` standardize 4 canonical `MealSlot` values (`breakfast`, `lunch_dinner`, `supper`, `snack_other`); keep 4 canonical `MealSlot` values and represent dessert via `#dessert` tag so Slice 4/5 planner matching stays 1:1.
- `totalTimeMinutes >= activeTimeMinutes` enforced by Zod & UI validation.
- Public recipe URLs and cross-household invite links stay deferred to Slice 6/8 (`ADR-0002`).

#### 4. Definition of Done

- Unit tests: `nutrition-engine` macro calculation + unit steppers; `shared-contracts` `imported` public block + step dependency validation; `applyZodSchema` nested object & array tests; `RecipesService` ownership & `ADR-0002` guards; Angular `RecipesStore`, `RecipeDetailPage` scaling, and `RecipeEditorPage` tests.
- API E2E (`apps/api-e2e`): CRUD lifecycle, search/tag/slot filters, ownership 403/404 isolation, `imported` + `isPublic: true` rejection at API & DB levels.
- Web E2E (`apps/web-e2e`): Create recipe via nested Signal Forms -> filter by slot/tag & search -> open Kartka z Kajetu -> scale by `0.5` + switch unit `<select>` -> verify `Simple Mode` hides macros -> edit & delete recipe.

---

### Slice 3: Thermomix-Style Cooking Mode (Micro-Steps, Wake Lock, Timers & Dependencies)

**Goal:** Turn every recipe into an interactive, hands-friendly distraction-free top-level route (`/cook/:id`) with `Screen Wake Lock`, step-scoped scaled ingredients (combining `ingredientIds` and inline `@` mentions), parallel top-bar `Background Timer` pills, and non-blocking Step Dependencies (an info banner plus a soft forward-entry confirmation; revised 2026-12-17, #39).

#### 1. User Story & Acceptance Criteria

- **Story:** As a cook in the kitchen with messy hands, I want a distraction-free one-step-per-screen guide that keeps my screen awake, shows only the scaled ingredients for the current step, lets background timers run while I prep later steps, and warns me if a step depends on an unfinished earlier step.
- **Acceptance Criteria:**
  1. Launching `Cooking Mode` from Kartka z Kajetu's article-end `Start Cooking` CTA (below the family note, mirroring the prototype; the `portions` stepper stays in the scaling card), plus a `"Resume cooking"` pill when a session for that recipe is active, or from a `Meal Plan Entry` (Slice 4), navigates to the top-level distraction-free route `/cook/:id` (sibling to `KajetShell` in `app.routes.ts` with `authGuard`, so sidebar/bottom nav never mount). `cookPortions` (defaulting to `recipe.baseServings` or the entry's `Cook Portions`) and origin `returnTo` are passed via Angular Router `state` (clean `/cook/:id` URL with no query params), with `cookPortions` persisted in the `CookingSession` `localStorage` record and `returnTo` read from `history.state` (validated via `isSafeReturnUrl`, defaulting to `/recipes/:id`).
  2. Acquires `navigator.wakeLock.request('screen')` on open, re-acquires on `visibilitychange` when returning to the tab, releases on exit (gracefully no-oping on unsupported browsers), and shows a subtle `"Screen awake"` status indicator in the header when active.
  3. Header displays recipe title, `Step X of N: <step.label>` (omitting the colon suffix when `step.label` is absent), chime mute/unmute toggle, subtle Wake Lock status indicator, and a `>= 40px` (`48px` opt-in) **Close** button.
  4. **Step-scoped ingredients & inline mentions:** Current step displays both:
     - An **"Ingredients in this step"** card covering the union of `step.ingredientIds` and `extractMentionedIngredientIds(step.stepText)`. When an ingredient has inline `@{ing:id|qty}` mentions with quantities in that step, the card sums those step-specific quantities (scaled by `cookPortions / recipe.baseServings`), falling back to the full scaled recipe quantity when selected via `ingredientIds` or quantity-less `@` mention. Steps with no assigned or mentioned ingredients omit the card.
     - Large readable `stepText` rendering highlighted, scaled inline `@` mention segments (`parseStepTextSegments`).
  5. **Step timers & Background Timer bar:** If `timerSeconds` is set, displays a large countdown + `Start` / `Pause`, plus `Reset` once started, paused, or finished (`>= 40px`, `48px` opt-in). **Every** started timer stays ticking in the top `Background Timer` bar across steps (`step.isBackground` serves only as an editorial/parallel-prep hint). Tapping a timer pill jumps straight to that step; reaching `00:00` auto-completes that step, highlights the pill in terracotta (`--primary`) until clicked or dismissed, plays a single Web Audio API chime (unlocked on user taps such as `Start`/`Start Cooking` and respecting the header mute toggle), and announces via `aria-live="polite"` toast/alert.
  6. **Step completion, peeking & progress navigation:** Advancing with `Next` (or `ArrowRight`) marks the step left behind as complete — the prototype's behavior; the manual `Mark done` toggle was dropped as redundant (revised 2026-12-15, #37). Steps carrying `timerSeconds` complete on timer expiry instead (AC 5); the auto-complete-on-`Next` guard for timer steps lands with the timers in Slice 3B (#38). The footer row carries `Previous` / `Next` (`Finish!` on the final step), and the header's `"All steps"` button opens a read-only step-list sheet/drawer to preview step labels, text, and timers without leaving the current step. Tapping a timer pill jumps straight to that step and jumped cooks return via `Previous` — the `returnStepIndex` / `"Back to Step X"` affordance and the footer step-progress strip were dropped in Slice 3D (revised 2026-12-17, #49); the `"All steps"` drawer is the only step sheet. Supports `ArrowLeft`/`ArrowRight`/`Escape` keyboard navigation when no dialog is open.
  7. **Step Dependencies, non-blocking (Slice 3E, #39):** Navigation is always free — `Next`, `Previous`, `ArrowRight`/`ArrowLeft`, and step jumps reach any step, including the final one. While the current step's `dependsOnStepId` dependency is not completed, a subtle warm-amber info banner tops the step card, naming the dependency step (step number + label) with a live remaining countdown while its timer runs and a quick-jump button to that step. Forward entry (`Next`/`ArrowRight`) into a dependent step asks a soft confirmation ONLY while the dependency step's timer is actively running and unacknowledged: "Continue anyway" acknowledges the dependency (persisted with the session, restored on reload) and advances immediately; Wait / stay (or closing the dialog) stays put. `Previous`, `ArrowLeft`, and jump navigations never prompt. Completion still comes only from auto-complete-on-`Next` or timer expiry — never a manual override. This revises the 2026-12-15 preview-gated `Next` decision (Slice 3C, #39): a cook must never be forced to start or wait out timers just to navigate, and may browse ahead freely.
  8. **Single-session lifecycle & refresh recovery:** Only one active `Cooking Mode` session is persisted in `localStorage` (`LocalStorageService`) so accidental refresh on `/cook/:id` restores timers and completed steps seamlessly; if a timer's `targetEndTimestampMs` expired while closed/reloading, it transitions silently to `finished`, auto-completes the step, and surfaces the terracotta pill + toast without replaying a stale chime. Browser `Back` leaves the session alive (auto-resuming on `/cook/:id` or via `"Resume cooking"` with its existing `Cook Portions`; `Start Cooking` with a different portion count updates `Cook Portions` or prompts if timers are active). Explicit `Close` clears immediately when idle or asks confirmation when timers are running/finished-unacknowledged; `Finish!` clears the session; starting a different recipe prompts before replacing active timers.

#### 2. Scope Across Nx Projects

- **`libs/shared-contracts`:** Ensure `RecipeMicroStepSchema` `label`, `isBackground`, and `dependsOnStepId` are exported cleanly (no new API DTOs required).
- **`libs/nutrition-engine`:** Add `scaleStepIngredients(step, ingredients, baseServings, cookPortions)` (resolving union of `ingredientIds` + `@` mention quantities and summing step-specific amounts per ingredient) returning step-scoped `ScaledIngredient[]`.
- **`apps/api`:** No new endpoints required (uses `GET /api/recipes/:id`).
- **`apps/web`:**
  - Add `WakeLockService` and `AudioCueService` in `features/cooking/services/`.
  - Build `features/cooking/` (`cooking.paths.ts` exporting `CookingPaths.ROOT = 'cook'`, `cooking.routes.ts` for `:id` + empty-id redirect, `CookingSessionStore` `@ngrx/signals` `signalStore` using standard `Date.now()` + `setInterval` for Vitest `vi.useFakeTimers()` and Playwright `page.clock` parity, `CookingModeView` reading `history.state.returnTo` with safe `/recipes/:id` fallback and handling 404/error state, `BackgroundTimerBar`, the non-blocking Step Dependency banner + soft forward-entry confirmation (AC 7), and `"All steps"` read-only preview sheet).
  - Wire top-level `CookingPaths.ROOT` route in `app.routes.ts` outside `KajetShell`, and add `Start Cooking` + `"Resume cooking"` UI to `RecipeDetailView` scaling card (`/recipes/:id`).

#### 3. Edge Cases & Prototype Gaps

- Prototype used array index `dependsOnStepIndex` and included a dev-only `3s` fast-forward button on timer pills. Real implementation resolves `dependsOnStepId` -> step index/number and excludes the `3s` fast-forward button from production UI; Vitest uses `vi.useFakeTimers()` and Playwright uses `page.clock.install()` / `fastForward()` against standard `Date.now()` + `setInterval`.
- Background tab throttling: compute timer remaining seconds from `targetEndTimestampMs - Date.now()` when running (freezing `remainingSeconds` on pause) rather than decrementing `-1` per `setInterval` tick so timers stay accurate when mobile screens lock or switch apps.
- Wake Lock permission/battery-saver rejection must fail silently without crashing Cooking Mode (and omit the `"Screen awake"` indicator when unacquired).
- Resetting a timer restores `step.timerSeconds`, clears its finished highlight, and un-marks auto-completion if the step was completed solely by timer expiry.
- Missing/deleted recipe on `/cook/:id` renders an accessible error state with a `"Back"` button to `returnTo` (or `/recipes`) and clears any stale `localStorage` session for that recipe ID.

#### 4. Definition of Done

- Unit tests: `scaleStepIngredients` (union of `ingredientIds` + partial `@`-mention summation) in `nutrition-engine`; `CookingSessionStore` timestamp-based timer accuracy (`vi.useFakeTimers()`), reload-expiry recovery, parallel timers, dependency resolution, `Close` guard / recipe-switch state, and `WakeLockService` / `AudioCueService` mock tests.
- Web E2E (Playwright): Launch from Kartka (`/recipes/:id` -> `/cook/:id`) -> start timer on Step 1 -> advance to Step 2 -> verify pinned timer pill -> open `"All steps"` read-only preview -> advance to dependent Step 3 (soft confirmation appears only while the dependency timer runs; acknowledge with "Continue anyway") -> fast-forward via `page.clock` and verify finish alert -> reload page and verify session recovery -> finish cooking flow returning to `returnTo`.
- Accessibility check: large touch targets (`>= 40px` baseline via `--kajet-touch-target`, `>= 48px` / `zen-button` `lg` opt-in for primary kitchen actions), keyboard `Escape`/`ArrowLeft`/`ArrowRight` support, `aria-live="polite"` on finished timer alert.

---

### Slice 4: Flexible Weekly Meal Planner, Dual-Portion Model, Compound Meals & Quick Kcal

**Goal:** Deliver the personal weekly meal planner (`MealPlanEntry`) across past, current, and future weeks with 4 chronological `MealSlot` sections, Dual-Portion controls (`cookPortions` vs `eatPortions`), Compound Meals, Quick Kcal + saved personal products, `Eating Out`, `Repeat this day today`, and the compact 1-row 4-bar Macro Footer.

#### 1. User Story & Acceptance Criteria

- **Story:** As a user planning my week, I want to navigate across weeks, manage 4 daily meal slots with independent cooking and personal eating portions, log Compound Meals or Quick Kcal, mark meals as Eating Out, and see my daily macro totals in a compact footer (when in `Macro Mode`).
- **Acceptance Criteria:**
  1. **Multi-week navigation:** `<< Week >>` arrows + `Today` quick-jump button + 7-day selector strip (`Mon`–`Sun`) showing meal-indicator dots. Past weeks show a `History` badge and (when meals exist) a `"Repeat this day today"` CTA that copies all non-removed entries onto today's date.
  2. **4 Chronological `MealSlot`s:** `Breakfast`, `Lunch/Dinner`, `Supper`, `Snack/Other`. Empty slots show dashed placeholder with `+ Add meal` (and `Suggest` wired in Slice 5). Filled slots show meal cards + `+ Add another` header action.
  3. **Dual-Portion Recipe Card:**
     - `Shopping / Cooking for:` (`cookPortions`) stepped by `0.5` (`>= 0.5`), formatted cleanly (using `unitConversions.yieldLabel` / `piecesPerPortion` when present, e.g. `1 tray (8 pcs)`). Visible in both `Simple Mode` and `Macro Mode`.
     - `My portions:` (`eatPortions` + `<select>` `eatUnit`: `por. / pcs / g / ml`) visible **only in `Macro Mode`**, scaling personal `kcal` / `P` / `C` / `F` without altering `cookPortions`.
     - Actions: `Cook` (opens Cooking Mode with `cookPortions`), `Swap` (wired in Slice 5), and `More (⋮)` popover menu with **Eating Out** toggle (strikes through title, dims card, zeroes macros, removes from shopping aggregation) and **Remove from plan**.
  4. **Compound Meal Card:** Displays top-level `cookPortions` (`0.5` stepper) and per-component gram steppers (`-` / `+` in `25g`/`50g` increments) calculating personal macros per component.
  5. **Quick Kcal & Saved Personal Products:** Visible in `Macro Mode`. Users can log quick `kcal/P/C/F` into any slot, optionally check _"Save to my products for future"_, creating a `Product` (`source: 'personal'`), and view/1-tap `+ Add today` from Profile or Quick Kcal picker.
  6. **Compact Macro Footer:** In `Macro Mode` on the Plan tab, a single-row floating bar shows 4 progress bars (`Kcal`, `P`, `C`, `F`) with `val/goal` tabular numbers. Completely hidden in `Simple Mode`.

#### 2. Scope Across Nx Projects

- **`libs/shared-contracts`:**
  - Add `product.ts` (`ProductResponseSchema`, `CreatePersonalProductSchema`, `ProductQuerySchema`).
  - Update `meal-plan.ts`: add `customLabel` (`z.string().trim().min(1).max(180).optional()`), `aisle` on `CompoundMealComponentSchema`, `UpdateMealPlanEntrySchema`, `MealPlanEntryResponseSchema` (with computed macros), `RepeatDaySchema`.
- **`libs/nutrition-engine`:**
  - Add `calculateCompoundMealMacros(components)` and `calculateDailyMacros(entries)` handling `eatingOut`, `recipe`, `compound`, `quick`.
- **`apps/api`:**
  - Add `customLabel` (`String?`) to `MealPlanEntry` in `schema.prisma` + `pnpm db:push`.
  - Build `ProductsModule` (`GET /api/products`, `POST /api/products` for personal/household products, `DELETE /api/products/:id`).
  - Build `MealPlansModule` (`GET /api/meal-plans?weekStart=YYYY-MM-DD`, `POST /api/meal-plans`, `PATCH /api/meal-plans/:id`, `DELETE /api/meal-plans/:id`, `POST /api/meal-plans/repeat-day`), saving `Product` atomically when `saveQuickAsProduct = true`.
- **`apps/web`:**
  - Build `features/planner/` (`PlannerStore`, `PlannerPage`, `WeekNavigator`, `DayStrip`, `MealCard` supporting `recipe` / `compound` / `quick` / `eatingOut`, `MealMoreMenu`, `AddMealToSlotDialog`, `CompoundMealBuilderDialog`, `QuickKcalDialog`, `MacroFooter`).
  - Extend `features/profile/` with `Saved Quick Products` section (`+ Add today` + delete).

#### 3. Edge Cases & Prototype Gaps

- **G6, G7, G10 Resolutions:** `eatPortions` stored in `eatUnit`, `customLabel` + component `aisle` added, and `saveQuickAsProduct` maps cleanly to `Product` (`gramsPerPiece: 100`, `defaultUnit: 'pcs'`).
- Switching `eatUnit` in the `<select>` on a Meal Card should convert the current `eatPortions` value to the closest valid unit value via `UnitConversions` (never resetting silently to `NaN` or `0`).
- Debounce/optimistic updates on rapid `-` / `+` stepper taps so UI feels instant while coalescing `PATCH` calls cleanly.
- `Cook` button on Compound Meal: if a component has `recipeId`, show a quick picker or open that recipe in Cooking Mode; if all components are plain products/items, disable `Cook` with clear tooltip/helper text rather than a "coming soon" toast.

#### 4. Definition of Done

- Unit tests: `nutrition-engine` daily/compound/eatUnit math; `MealPlansService` repeat-day & `saveQuickAsProduct` transaction; `PlannerStore` optimistic stepper & `MacroFooter` computed totals.
- API E2E: Create/update/delete `MealPlanEntry` (recipe, compound, quick), `repeat-day`, `eatingOut` toggle, `Products` personal list.
- Web E2E: Navigate week -> add meal to empty slot -> adjust `cookPortions` vs `eatPortions` + switch `eatUnit` -> verify Macro Footer updates -> toggle `Simple Mode` to verify Macro Footer & `My portions` disappear.

---

### Slice 5: Smart Suggestions — Slot Suggest, Lighter Swap & Suggest Day

**Goal:** Help users fill empty days effortlessly and stay within macro goals without guilt via Slot Suggestions, the `Swap` modal (showing which meal is being replaced + calorie savings), unobtrusive over-limit recovery (`+X kcal · Lighter`), and `Suggest Day`.

#### 1. User Story & Acceptance Criteria

- **Story:** As a user planning meals or exceeding my calorie target, I want Kajet to suggest fitting recipes for a single slot or a full day, and offer Lighter Swaps showing exact calorie savings so I can adjust my plan in two taps.
- **Acceptance Criteria:**
  1. Empty slot placeholder `Suggest` button opens suggestions prioritizing recipes whose `defaultSlots` include the slot (falling back to all recipes if fewer than 3 match).
  2. Clicking `Swap` on any meal card opens the Swap modal clearly displaying the **`Replacing (<slot>)`** callout card (thumbnail, title, current kcal in `Macro Mode`) and candidate replacements.
  3. When daily `kcal > dailyKcalGoal` in `Macro Mode`, the Macro Footer shows a compact, non-intrusive trigger (`+X kcal over goal · Suggest lighter` on mobile / `+X kcal · Lighter` inline on desktop) targeting the highest-calorie recipe meal of the day.
  4. Inside the **Lighter Swap** modal:
     - If the day has >1 swappable recipe meals, a `<select>` lets the user pick _which_ meal to replace without closing the modal.
     - Displays `Currently: X kcal · need to cut at least Y kcal`.
     - Lists lower-calorie alternatives (including a 1-portion variant of the current recipe if `eatPortions > 1`) sorted by calorie savings with `−X kcal` badges (highlighted in sage green `#3D6B52` when the swap brings the day under goal).
  5. Clicking **Suggest Day** opens a 4-slot preview tailored to the user's `dailyKcalGoal` (in `Macro Mode`, or balanced variety in `Simple Mode`) with 1-click **Apply Full Day** (replacing or filling the selected day's slots).

#### 2. Scope Across Nx Projects

- **`libs/shared-contracts`:** Add `suggestions.ts` (`SlotSuggestionQuerySchema`, `LighterSwapQuerySchema`, `LighterSwapCandidateSchema`, `SuggestDayResponseSchema`, `ApplySuggestedDaySchema`).
- **`libs/nutrition-engine`:** Implement `rankSlotSuggestions`, `rankLighterSwaps` (supporting reduced-portion self-swap + lower-kcal recipes + `fitsDailyGoal` flag), and `buildSuggestedDayPlan` (greedy/knapsack slot matching against `dailyGoals`).
- **`apps/api`:** Extend `MealPlansModule` with `GET /api/meal-plans/suggestions/slot`, `GET /api/meal-plans/suggestions/lighter`, `POST /api/meal-plans/suggestions/day`, `POST /api/meal-plans/suggestions/day/apply`.
- **`apps/web`:** Build `SwapAndSuggestDialog` (Add-to-Slot, Slot-Suggest, Swap, Lighter Swap modes), `SuggestDayDialog`, and wire the over-limit trigger inside `MacroFooter`.

#### 3. Edge Cases & Prototype Gaps

- What if the user has only 1–2 recipes in their Kajet? Return graceful empty/partial state prompting `"Add more recipes to get lighter alternatives"` instead of an empty blank modal.
- `Simple Mode` users clicking `Suggest` or `Suggest Day` must see recipe suggestions _without_ any `kcal` or `−X kcal` badges.
- Replacing a meal preserves `slot` and resets `eatPortions: 1, eatUnit: 'portion'` (or updates via `PATCH /api/meal-plans/:id`).

#### 4. Definition of Done

- Unit tests: `nutrition-engine` lighter-swap ranking (including `eatPortions > 1` self-reduction) & full-day builder; `MealPlansService` suggestion endpoints.
- API E2E: Lighter swap candidates strictly lower kcal than target meal; Apply Day replaces/populates slots atomically.
- Web E2E: Trigger over-limit banner -> switch target meal in Lighter Swap `<select>` -> apply swap -> verify Macro Footer drops below goal.

---

### Slice 6: Household Kitchen, Smart Shared Shopping List, Pantry Staples & Real-Time Sync

**Goal:** Deliver the `Household`-scoped shared `ShoppingList` and `PantryStaple` workflows (`ADR-0004`): multi-member household management, automatic weekly aggregation across household members with `aggregationKey` checkmark preservation, Member initials avatars, collapsed-by-default `PantryStaple` re-add, and live WebSocket synchronization.

#### 1. User Story & Acceptance Criteria

- **Story:** As a household member shopping for the week, I want an aisle-grouped shopping list automatically built from everyone's planned meals (excluding Eating Out) that preserves my checked items when the plan changes, syncs live with my partner's phone, and lets me double-check Pantry Staples at home.
- **Acceptance Criteria:**
  1. **Household Management (in Profile):** Users see their active `Household`, member list with initials badges, can generate/copy an `inviteCode`, join another household via `inviteCode`, or switch `activeHouseholdId` (switching re-scopes Shopping List & Pantry without touching personal Recipes).
  2. **Smart Aggregation:** `GET /api/shopping-list?weekStart=YYYY-MM-DD` aggregates all non-`eatingOut`, non-`quick` `MealPlanEntry` rows for the active `Household` across all its members (`ADR-0004`), scaling recipe ingredients by `cookPortions / baseServings` and compound meal components appropriately, grouped into the 10 canonical `SupermarketAisle` sections (hiding empty aisles).
  3. **Checkmark Preservation:** Upserts use `(household_id, plan_week_start, aggregation_key)` partial unique index so editing portions or adding meals updates `quantity` and `memberIds` **without resetting `checked = true`** (`ADR-0004`).
  4. **Member Avatars:** When the household has >1 member (or Shared List view is enabled), each item shows up to 2 circular member initials badges (`TY`, `AN`) plus `+N` overflow badge.
  5. **Manual Items:** Users can add manual items (`name`, `quantity`, `unit`, `aisle`), check/uncheck them, and delete manual items or clear checked manual items.
  6. **Pantry Staples (`PantryStaple`):** Rendered in a **collapsed-by-default** accordion (`"Check if you have at home (Pantry · N)"`) matching recipe ingredients by `productId` then normalized lowercase name (`ADR-0004`). Shows `lastBoughtAt` and a 1-tap `+ Add to list` button that inserts a manual `ShoppingListItem` and flags `isLow = true`. Checking off a pantry-linked shopping item updates `PantryStaple.lastBoughtAt = now()` and `isLow = false`.
  7. **Real-Time Sync & Export:** WebSocket gateway (`household:<id>` room) broadcasts item check/uncheck, manual add/delete, and plan-triggered re-aggregations in real time. Share modal lets the user copy a clean aisle-grouped text list (or trigger Web Share API for WhatsApp/SMS) and copy the household invite link.

#### 2. Scope Across Nx Projects

- **`libs/shared-contracts`:**
  - Add `household.ts` (`CreateHouseholdSchema`, `JoinHouseholdSchema`, `SwitchHouseholdSchema`, `HouseholdDetailSchema`, `HouseholdMemberSchema`).
  - Update `shopping.ts` (`ShoppingListResponseSchema`, `UpdateShoppingItemSchema`, `CreatePantryStapleSchema`, `PantryStapleSchema` with `defaultQuantity`, `defaultUnit`).
- **`libs/nutrition-engine`:**
  - Extend `aggregateShoppingIngredients` to support `CompoundMeal` component sources, filter/split `PantryStaple` matches (`productId` then normalized lowercase name), and emit deterministic `aggregationKey` (`${identity}|${unit}`).
- **`apps/api`:**
  - Add `defaultQuantity` (`Float @default(1)`) & `defaultUnit` (`IngredientUnit @default(pcs)`) to `PantryStaple` in `schema.prisma` + `pnpm db:push`.
  - Expand `HouseholdsModule` (create, invite code regeneration, join, switch `activeHouseholdId`, remove/leave).
  - Build `ShoppingListModule` (idempotent weekly sync/upsert using partial unique index, check/uncheck with `lastBoughtAt` update, manual CRUD) & `PantryStaplesModule`.
  - Build `ShoppingGateway` (NestJS WebSocket gateway authenticated via JWT/cookie, emitting `shopping:updated` events to `householdId` room).
- **`apps/web`:**
  - Build `features/shopping/` (`ShoppingStore`, `ShoppingPage`, `AisleGroupCard`, `ShoppingItemRow` with `MemberAvatars` `@shared/components/member-avatars`, `ManualItemForm`, `PantryStaplesAccordion` defaulting to collapsed, `ShareShoppingListDialog`, `ShoppingRealtimeService`).
  - Update `ProfileFeature` with `HouseholdSection` (switch household, invite code, member list).
  - Update sidebar & mobile bottom nav Shopping badge with live `toBuyCount`.

#### 3. Edge Cases & Prototype Gaps

- **G2, G8, G9, G11 Resolutions:** Partial unique index, 10 canonical aisles, collapsed-by-default Pantry, `PantryStaple` `defaultQuantity`/`defaultUnit`, and real `memberIds` from `MealPlanEntry.userId` resolved here.
- If a recipe ingredient is deleted/changed or a meal is toggled to `eatingOut` after being aggregated, stale non-manual `ShoppingListItem` rows for that week must be pruned cleanly during upsert.
- WebSocket reconnection: on reconnect, re-fetch `GET /api/shopping-list` to reconcile any missed mobile checkmarks.

#### 4. Definition of Done

- Unit tests: `nutrition-engine` aggregation + pantry matching + `aggregationKey` determinism; `ShoppingListService` checkmark preservation test; `ShoppingStore` state tests.
- API E2E: Two users in one `Household` plan different meals -> verify merged quantities + both `memberIds` -> check item -> re-plan meal -> verify `checked` stays `true` -> `PantryStaple` add-to-list + check-off updates `lastBoughtAt`.
- Web E2E: View grouped aisles -> check item -> expand collapsed Pantry -> 1-tap `+ Add to list` -> verify item appears in aisle list and badge updates.

---

### Slice 7: Async AI Import Pipeline (Link Video/Blog, Dietitian PDF, Photo OCR) + BYOK / Ollama

**Goal:** Deliver the full `Add to Kajet` import experience (`Link`, `PDF`, `Photo` — plus a `Manual` path that just creates an `original` recipe) backed by BullMQ + Redis workers, BYOK / Ollama LLM providers, one canonical English prompt (`targetLanguage`, `unitSystem`), `ImportedRecipeDraftSchema` validation, and a file-upload/screenshot fallback (`AGENTS.md`). Backend `ImportSourceKind` is collapsed to `link | file` (Slice 2a decision): PDF, Photo, and other uploads all enqueue as `sourceKind: 'file'`; pasted raw text is never an `ImportJob` — users create a normal `original` recipe instead.

#### 1. User Story & Acceptance Criteria

- **Story:** As a user collecting recipes from YouTube, Instagram, blogs, dietitian PDFs, or handwritten family notebooks, I want to paste a link or upload a file, let Kajet convert it into clean step-by-step private cards (or a 7-day meal plan), and retry or add the recipe manually if extraction fails.
- **Acceptance Criteria:**
  1. **Link Tab:** Live URL detector identifies video sources (`youtube.com`, `youtu.be`, `instagram.com`, `tiktok.com`) vs. culinary blogs/articles (`http(s)`) — purely transient for pipeline/UX purposes, never persisted on `Recipe` — submits `POST /api/import-jobs` (`sourceKind: 'link'`), and returns `202 Accepted` with `ImportJob`.
  2. **PDF Tab:** Upload a dietitian 7-day PDF (`multipart/form-data`), choose target start week (`Monday`), enqueue `sourceKind: 'file'`, and produce private `imported` recipes + `MealPlanEntry` rows for the week.
  3. **Photo Tab:** Upload or capture a photo (`image/jpeg`, `image/png`, `image/webp`) of a handwritten/printed recipe, enqueue `sourceKind: 'file'`, and produce a structured private `imported` recipe.
  4. **Manual Fallback:** When a Link/File job fails (`status: 'failed'`), the user is guided to create the recipe manually — a plain `original` recipe via the standard creation flow — rather than submitting a `raw_text` job (removed in Slice 2a).
  5. **Privacy & Contract Guarantees:** Every AI-created `Recipe` is locked to `sourceType: 'imported'` and `isPublic: false`, validated against `ImportedRecipeDraftSchema` (with automatic repair retry on Zod failure), and transforms prose into concise micro-steps with timers & step-scoped ingredients.
  6. **BYOK & Local Ollama:** Profile Settings lets users configure an AI provider (`OpenAI`, `Gemini`, `Anthropic`, or self-hosted `Ollama` base URL + model) stored securely (encrypted at rest on server) or using server-configured self-hosted defaults.
  7. **Realtime Status:** UI shows non-blocking job status pill/toast (`Queued` -> `Extracting...` -> `Ready! Open Kartka z Kajetu` / `Add manually instead`).

#### 2. Scope Across Nx Projects

- **`libs/shared-contracts`:**
  - Extend `import-job.ts`: add `ImportJobResponseSchema` (including `resultRecipeId`, `resultSummary`, `errorMessage`), `AiProviderConfigSchema` (`provider`: `'openai' | 'gemini' | 'anthropic' | 'ollama'`, `model`, `baseUrl`, `apiKey`), `ImportedWeekPlanDraftSchema`, and a transient `classifyImportUrl(url)` helper (`'video' | 'blog' | null`) used only inside the import pipeline/UX — its result is never persisted on `Recipe` (Slice 2a decision). `ImportSourceKind` stays collapsed to `link | file`.
- **`libs/nutrition-engine`:** No changes needed.
- **`apps/api`:**
  - Update `ImportJob` in `schema.prisma` (`sourceMimeType`, `targetWeekStart`, `resultSummary Json?`) + add `UserAiConfig` model (encrypted API key via AES-256-GCM using `ENCRYPTION_KEY` in `EnvSchema`) + `pnpm db:push`. **File-storage decision deferred to this slice:** Slice 2a removed `rawText` and kept `ImportJob` as metadata-only; here we decide whether uploaded PDF/photo files are persisted (object storage / `sourceFileKey`) or processed transiently and deleted after completion (see edge cases below).
  - Add `ImportJobsModule` (`BullModule.forRootAsync` using `REDIS_URL`), multipart upload validation (MIME + max size limits), content extractors (HTML/JSON-LD recipe scraper, video metadata/captions, PDF text extractor, Vision OCR pass), canonical English prompt builder (`targetLanguage`, `unitSystem`), LLM provider adapters (OpenAI/Gemini/Anthropic/Ollama), Zod validation + 1 retry repair loop, WebSocket status emission.
- **`apps/web`:**
  - Expand `AddRecipeDialog` (`Link`, `PDF`, `Photo` tabs; failed jobs guide users to create the recipe manually via the standard `Manual` flow — no raw-text panel), `ImportJobsStore` (tracking active jobs via WebSocket + polling fallback), and `AiProviderSettings` card in `ProfileFeature`.

#### 3. Edge Cases & Prototype Gaps

- **G12 Resolution:** Adds file upload handling, `resultSummary` for multi-day PDF plans, and encrypted BYOK / Ollama configuration.
- SSRF protection on `Link` URL fetching (block private/loopback/link-local IP ranges before fetching external HTML!).
- Graceful degradation when Redis/BullMQ worker or AI key is missing: return clear actionable error (`400`/`503`) pointing user to manual recipe creation or AI Settings rather than hanging in `queued`.
- Temporary uploaded PDF/photo files deleted immediately after worker completion/failure.

#### 4. Definition of Done

- Unit tests: transient platform detection (`classifyImportUrl`, pipeline-internal only), prompt builder (`en`/`pl` + `metric`/`imperial`), SSRF URL validator, Zod repair/validation, `ImportedRecipeDraftSchema` strict `imported` lock, encrypted key roundtrip.
- API E2E (with mocked LLM adapter): Enqueue link/file (PDF, photo) jobs -> worker processes -> creates private `Recipe` (`isPublic === false`) and `MealPlanEntry` rows -> failure path transitions to `failed` with sanitized `errorMessage`.
- Web E2E: Paste YouTube vs blog link -> see live type badge -> submit -> observe async completion toast -> open imported Kartka z Kajetu -> verify private lock badge.

---

## Post-MVP / Phase 2 Slices

### Slice 8: Cross-Household Content Sharing (`RecipeCollection`, `ShareGrant`), Public Cookbook & Anonymous Shopping Share

- **Scope:** Implements `ADR-0004` cross-household sharing of `original` recipes only (`RecipeCollection`, `ShareGrant`, recipient email/link grant, optional read-only public recipe permalink) while strictly enforcing `ADR-0002` (`imported` recipes never leave private ownership). Also adds `Household.shoppingShareToken` for anonymous/non-member shopping list sharing (deferred from MVP Slice 6 per **G11**).
- **Nx Touchpoints:** `shared-contracts` (`sharing.ts`), `api` (`CollectionsModule`, `ShareGrantsModule`), `web` (`features/collections/`, share drawer on `RecipeDetailDialog` disabled for `imported`).

### Slice 9: External Food Catalogs (Open Food Facts & USDA), Auto-Nutrition Matching & Offline PWA Sync Queue

- **Scope:** Live search against Open Food Facts & USDA FoodData Central APIs cached in `Product` (`open_food_facts` | `usda`), automatic ingredient-to-product linking during manual entry & AI import, plus IndexedDB offline mutation queue (`ShoppingList` checkmarks & `CookingMode` state) for zero-signal supermarkets.
- **Nx Touchpoints:** `shared-contracts` (`ProductSearchSchema`), `nutrition-engine` (fuzzy unit-to-gram normalization), `api` (`ProductsModule` external adapters), `web` (`OfflineSyncService` + `ngsw-config.json` API caching strategy).

### Slice 10: Open-Core Cloud SaaS (`apps/api/src/cloud/`) & Print / PDF Export

- **Scope:** Activates `KAJET_EDITION=cloud` capabilities strictly isolated in `apps/api/src/cloud/` (enforced by ESLint `no-restricted-imports` so core modules remain 100% unlocked in `self-hosted` mode per `ADR-0002`): subscription billing, managed AI token quotas, multi-tenant rate limits. Adds clean print stylesheet for "Kartka z Kajetu" & 7-day meal plan PDF export.
- **Nx Touchpoints:** `api` (`src/cloud/*`), `web` (edition-aware quota banner only shown when `/api` reports `edition: 'cloud'`, print CSS on `RecipeDetailDialog`).
