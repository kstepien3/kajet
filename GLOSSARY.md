# Kajet

Kajet is a family cookbook, step-by-step cooking assistant, personal weekly meal planner, and shared household shopping list with optional macro tracking.

## Language

### Users, Households & Modes

**Kajet**:
The application itself: a calm digital family cookbook, cooking assistant, meal planner, and shared shopping companion.
_Avoid_: App, Platform, Tool

**Household**:
A shared physical kitchen (cohabiting family or partners) that shares a Shopping List and Pantry Staples. Separate from recipe and product Content Sharing across households.
_Avoid_: Family, Group, Team, Tenant

**Member**:
A user belonging to a Household, identified on shared shopping items by initials or avatar. Canonical for the domain entity and API/contract types; `Profile` is permitted specifically for the personal settings UI route/view (`features/profile`, `ProfileView`).
_Avoid_: Family member, Account, Profile (for domain/API types)

**Simple Mode**:
The default calm cookbook, planner, and shopping experience with all calories, macros, and nutrition goals hidden.
_Avoid_: Basic mode, Lite mode, Parent mode

**Macro Mode**:
The optional user mode that reveals daily nutrition targets, per-meal macros, macro footer, and Lighter Swap suggestions.
_Avoid_: Diet mode, Pro mode, Fitness mode

### Cookbook, Sharing & Cooking Mode

**Recipe**:
A user-owned structured dish with yield metadata, normalized ingredients, unit conversions, and ordered micro-steps.
_Avoid_: Dish, Meal template, Formula

**Origin Type**:
Whether a Recipe is `original` (user-authored and eligible for future public sharing) or `imported` (private personal-use adaptation permanently blocked from public publishing).
_Avoid_: Visibility, License type, Privacy level

**Cooking Mode**:
The full-screen, distraction-free, one-step-per-screen kitchen view using Screen Wake Lock, step-scoped ingredients, and Background Timers.
_Avoid_: Chef mode, Walkthrough, Player

**Kartka z Kajetu**:
The Cookbook's Recipe detail view — the single-Recipe card with hero, equipment, the portions scaling card, ingredients, Micro-Steps, family note, and the Cooking Mode launch CTA.
_Avoid_: Recipe page, Detail modal, Recipe sheet

**Micro-Step**:
A single Cooking Mode screen displaying only the action, optional timer, and scaled ingredients needed for that step.
_Avoid_: Instruction, Paragraph, Stage

**Background Timer**:
Any started **Micro-Step** timer that continues ticking in the **Cooking Mode** top bar while the cook moves across steps; a finished timer's pill stays pinned in the bar until the cook dismisses it in place, and dismissal never undoes the step's completion. A step's parallel-prep designation marks steps intended to run alongside subsequent prep.
_Avoid_: Async step, Alarm, Countdown

**Active Cooking Banner**:
The compact docked reminder in the app shell that a **Cooking Mode** session is live while the cook is elsewhere in Kajet — Recipe, current **Micro-Step**, and most-urgent **Background Timer**; one tap returns to the session, and ✕ discards the session after confirmation.
_Avoid_: Resume pill, Cooking toast, Notification banner

**Step Dependency**:
A link from a **Micro-Step** to an earlier **Micro-Step** that must finish first. While the dependency is open, `Next` shows a read-only **Step Preview** of the following step in place (with a waiting badge naming the unfinished step) instead of advancing; the cook returns with "Go back to latest step". Completion comes only from auto-complete-on-`Next` or timer expiry — never a manual override.
_Avoid_: Prerequisite, Blocker, Lock, warning banner

**Step Preview**:
The read-only display of the following step shown when a gated `Next` is held by an open **Step Dependency**. Carries a waiting badge naming the step to finish first, and swaps the footer to "Go back to latest step". Ephemeral UI state: never persisted, so a reload always returns to the active step.
_Avoid_: Banner, Modal, dialog

### Nutrition & Products

**Product**:
A reference food item (from Open Food Facts, USDA FoodData Central, or user-owned custom food) carrying per-100g/100ml nutrition data and supermarket aisle metadata.
_Avoid_: Food item, Catalog item, Ingredient master

**Ingredient**:
A Recipe entry pairing a Product or custom item name with a base quantity, unit, supermarket aisle, optional inline macros, and Micro-Step assignment.
_Avoid_: Component, Supply, Raw material

### Meal Planning & Portions

**Meal Plan Entry**:
A Member's planned or logged meal in a specific date and Meal Slot, backed by a Recipe, Compound Meal components, or Quick Kcal.
_Avoid_: Meal log, Scheduled dish, Calendar event

**Meal Slot**:
One of the four chronological daily meal groupings: `Breakfast`, `Dinner` (enum `lunch_dinner`), `Supper`, or `Snack` (enum `snack_other`).
_Avoid_: Meal category, Time of day, Period

**Cook Portions**:
The batch multiplier (stepped by `0.5`) that scales Shopping List quantities and Cooking Mode ingredients for a Meal Plan Entry.
_Avoid_: Recipe servings, Shopping multiplier, Batch size

**Eat Portions**:
The Member's personal consumption quantity and unit (`por.`, `pcs`, `g`, `ml`) that scales only personal calorie and macro tracking.
_Avoid_: Personal servings, Logged amount, Intake ratio

**Compound Meal**:
A Meal Plan Entry composed of multiple independent Recipe or Product components with individual gram amounts for personal macros and a shared Cook Portions multiplier.
_Avoid_: Combo, Multi-dish meal, Plate

**Eating Out**:
A Meal Plan Entry state indicating the meal is eaten outside the home and excluded from Shopping List aggregation.
_Avoid_: Skipped, Restaurant, Dining out

**Quick Kcal**:
A fast manual calorie and macro entry on a Meal Plan Entry that can optionally be saved as a reusable personal Product.
_Avoid_: Manual calories, Ad-hoc entry, Custom log

**Lighter Swap**:
A swap suggestion highlighting calorie savings (`-X kcal`) when replacing an over-target Meal Plan Entry.
_Avoid_: Diet alternative, Substitute

### Shopping & Pantry

**Shopping List**:
A Household-wide, aisle-grouped list auto-aggregated from non-`Eating Out` Meal Plan Entries across Household Members plus manual items, annotated with Member avatars.
_Avoid_: Grocery list, Cart, Basket

**Pantry Staple**:
A staple item kept at home (such as oil, salt, or spices) tracked in a collapsed check-at-home section with its last-bought date and one-tap Shopping List re-add.
_Avoid_: Pantry item, Home stock, Inventory item

### AI Import

**Import Job**:
An asynchronous extraction task converting an AI Import source (`link` or `file` — a video/blog link, 7-day dietitian PDF, or recipe photo) into a structured private `imported` Recipe or Meal Plan Entries.
_Avoid_: Scraper task, Extraction, Ingestion
