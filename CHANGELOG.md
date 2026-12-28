# Changelog

## [0.3.0](https://github.com/kstepien3/kajet/compare/v0.2.0...v0.3.0) (2026-12-28)


### Features

* **api:** add NestJS API app and configure web proxy ([9d7bb74](https://github.com/kstepien3/kajet/commit/9d7bb7457642ddc65b793f6b69acd0adc5926d1f))
* **api:** Slice 1A — Member Auth, Atomic Default Household & DB Invariants ([#8](https://github.com/kstepien3/kajet/issues/8)) ([#12](https://github.com/kstepien3/kajet/issues/12)) ([51a533f](https://github.com/kstepien3/kajet/commit/51a533f3496ec973211ec5d5f2134c2f417baaac))
* **cooking:** Slice 3 — Cooking Mode, Step Dependencies & Active Cooking Banner ([#46](https://github.com/kstepien3/kajet/issues/46)) ([0f72db2](https://github.com/kstepien3/kajet/commit/0f72db2b9c9657f44bc8043d311f602517d45748))
* **meal-plan:** Slice 4A — Weekly ISO Planner, Dual-Portion Recipe Cards, Repeat Day & Cooking Launch ([#52](https://github.com/kstepien3/kajet/issues/52)) ([#57](https://github.com/kstepien3/kajet/issues/57)) ([7b7d8f9](https://github.com/kstepien3/kajet/commit/7b7d8f9d13a099d78205ef8e7c39b8459c8c0ff7))
* **meal-plan:** Slice 4B — Compound Meals: Component Math, Builder/Edit Dialog, 25 g Steppers & Cooking Picker ([#53](https://github.com/kstepien3/kajet/issues/53)) ([#60](https://github.com/kstepien3/kajet/issues/60)) ([ebd6f4d](https://github.com/kstepien3/kajet/commit/ebd6f4de060b6fa37997b4995d8faa24da91d318))
* **recipes:** Slice 2 — Recipe Contracts, CRUD API, Cookbook Grid & Kartka z Kajetu ([#22](https://github.com/kstepien3/kajet/issues/22), [#23](https://github.com/kstepien3/kajet/issues/23)) ([#35](https://github.com/kstepien3/kajet/issues/35)) ([fda5254](https://github.com/kstepien3/kajet/commit/fda5254b48270166c9227fa327f805cb49d0b1de))
* Slice 5A — smart suggestions (contracts, engine, API endpoints) ([#78](https://github.com/kstepien3/kajet/issues/78)) ([b688b68](https://github.com/kstepien3/kajet/commit/b688b6857badaefd29cb22faf3df68721d6b0783))
* **web:** add Angular web app and prepare NestJS workspace ([113fe38](https://github.com/kstepien3/kajet/commit/113fe388d8fd6c3df499d960f35cb877028397aa))
* **web:** Slice 1B — Responsive App Shell, @ui/* Parents Test Primitives, Simple/Macro Mode & Profile ([#9](https://github.com/kstepien3/kajet/issues/9)) ([#13](https://github.com/kstepien3/kajet/issues/13)) ([483f4ad](https://github.com/kstepien3/kajet/commit/483f4ad0dc735e0a878027d012f20a0629bb7f17))
* **web:** Slice 5B — Slot Suggest, Swap & MacroFooter Lighter Flow ([#86](https://github.com/kstepien3/kajet/issues/86)) ([d98ca49](https://github.com/kstepien3/kajet/commit/d98ca4983fde9c510aa43836a298cd72b3622e25))
* **web:** Slice 5C — SuggestDayDialog, day-header entry point & full-stack E2E ([#88](https://github.com/kstepien3/kajet/issues/88)) ([068de31](https://github.com/kstepien3/kajet/commit/068de317a06296e217fc6befe632195a7971dbac))


### Bug Fixes

* **docker:** allow prisma build scripts in pnpm 12 and clean up premature draft release PR ([#76](https://github.com/kstepien3/kajet/issues/76)) ([49e9e2d](https://github.com/kstepien3/kajet/commit/49e9e2d0b20f498705c42d802ebdbef1b3941a3d))
* **docker:** declare prisma in api dependencies for prisma7.config.ts ([#80](https://github.com/kstepien3/kajet/issues/80)) ([d42ea2d](https://github.com/kstepien3/kajet/commit/d42ea2d6234f6b97b315e0aa42b7b4e469dcac64))
* **web:** disable double-tap zoom on mobile via touch-action: manipulation ([#83](https://github.com/kstepien3/kajet/issues/83)) ([a4ce2bb](https://github.com/kstepien3/kajet/commit/a4ce2bb15f98c4cd6820fe62a725eab59d747654))
* **web:** drop the visible "Więcej" label from the meal-card More button ([#66](https://github.com/kstepien3/kajet/issues/66)) ([c712006](https://github.com/kstepien3/kajet/commit/c712006df4b0c4e1cda7154b9ba1027dbdc16ed1))

## [0.2.0](https://github.com/kstepien3/kajet/compare/v0.1.3...v0.2.0) (2026-12-28)


### Features

* Slice 5A — smart suggestions (contracts, engine, API endpoints) ([#78](https://github.com/kstepien3/kajet/issues/78)) ([b688b68](https://github.com/kstepien3/kajet/commit/b688b6857badaefd29cb22faf3df68721d6b0783))
* **web:** Slice 5B — Slot Suggest, Swap & MacroFooter Lighter Flow ([#86](https://github.com/kstepien3/kajet/issues/86)) ([d98ca49](https://github.com/kstepien3/kajet/commit/d98ca4983fde9c510aa43836a298cd72b3622e25))
* **web:** Slice 5C — SuggestDayDialog, day-header entry point & full-stack E2E ([#88](https://github.com/kstepien3/kajet/issues/88)) ([068de31](https://github.com/kstepien3/kajet/commit/068de317a06296e217fc6befe632195a7971dbac))


### Bug Fixes

* **web:** disable double-tap zoom on mobile via touch-action: manipulation ([#83](https://github.com/kstepien3/kajet/issues/83)) ([a4ce2bb](https://github.com/kstepien3/kajet/commit/a4ce2bb15f98c4cd6820fe62a725eab59d747654))

## [0.1.3](https://github.com/kstepien3/kajet/compare/v0.1.2...v0.1.3) (2026-12-21)


### Bug Fixes

* **docker:** declare prisma in api dependencies for prisma7.config.ts ([#80](https://github.com/kstepien3/kajet/issues/80)) ([d42ea2d](https://github.com/kstepien3/kajet/commit/d42ea2d6234f6b97b315e0aa42b7b4e469dcac64))

## [0.1.2](https://github.com/kstepien3/kajet/compare/v0.1.1...v0.1.2) (2026-12-20)


### Bug Fixes

* **docker:** allow prisma build scripts in pnpm 12 and clean up premature draft release PR ([#76](https://github.com/kstepien3/kajet/issues/76)) ([49e9e2d](https://github.com/kstepien3/kajet/commit/49e9e2d0b20f498705c42d802ebdbef1b3941a3d))

## [0.1.1](https://github.com/kstepien3/kajet/compare/v0.1.0...v0.1.1) (2026-12-20)


### Features

* **api:** add NestJS API app and configure web proxy ([9d7bb74](https://github.com/kstepien3/kajet/commit/9d7bb7457642ddc65b793f6b69acd0adc5926d1f))
* **api:** Slice 1A — Member Auth, Atomic Default Household & DB Invariants ([#8](https://github.com/kstepien3/kajet/issues/8)) ([#12](https://github.com/kstepien3/kajet/issues/12)) ([51a533f](https://github.com/kstepien3/kajet/commit/51a533f3496ec973211ec5d5f2134c2f417baaac))
* **cooking:** Slice 3 — Cooking Mode, Step Dependencies & Active Cooking Banner ([#46](https://github.com/kstepien3/kajet/issues/46)) ([0f72db2](https://github.com/kstepien3/kajet/commit/0f72db2b9c9657f44bc8043d311f602517d45748))
* **meal-plan:** Slice 4A — Weekly ISO Planner, Dual-Portion Recipe Cards, Repeat Day & Cooking Launch ([#52](https://github.com/kstepien3/kajet/issues/52)) ([#57](https://github.com/kstepien3/kajet/issues/57)) ([7b7d8f9](https://github.com/kstepien3/kajet/commit/7b7d8f9d13a099d78205ef8e7c39b8459c8c0ff7))
* **meal-plan:** Slice 4B — Compound Meals: Component Math, Builder/Edit Dialog, 25 g Steppers & Cooking Picker ([#53](https://github.com/kstepien3/kajet/issues/53)) ([#60](https://github.com/kstepien3/kajet/issues/60)) ([ebd6f4d](https://github.com/kstepien3/kajet/commit/ebd6f4de060b6fa37997b4995d8faa24da91d318))
* **recipes:** Slice 2 — Recipe Contracts, CRUD API, Cookbook Grid & Kartka z Kajetu ([#22](https://github.com/kstepien3/kajet/issues/22), [#23](https://github.com/kstepien3/kajet/issues/23)) ([#35](https://github.com/kstepien3/kajet/issues/35)) ([fda5254](https://github.com/kstepien3/kajet/commit/fda5254b48270166c9227fa327f805cb49d0b1de))
* **web:** add Angular web app and prepare NestJS workspace ([113fe38](https://github.com/kstepien3/kajet/commit/113fe388d8fd6c3df499d960f35cb877028397aa))
* **web:** Slice 1B — Responsive App Shell, @ui/* Parents Test Primitives, Simple/Macro Mode & Profile ([#9](https://github.com/kstepien3/kajet/issues/9)) ([#13](https://github.com/kstepien3/kajet/issues/13)) ([483f4ad](https://github.com/kstepien3/kajet/commit/483f4ad0dc735e0a878027d012f20a0629bb7f17))


### Bug Fixes

* **web:** drop the visible "Więcej" label from the meal-card More button ([#66](https://github.com/kstepien3/kajet/issues/66)) ([c712006](https://github.com/kstepien3/kajet/commit/c712006df4b0c4e1cda7154b9ba1027dbdc16ed1))
