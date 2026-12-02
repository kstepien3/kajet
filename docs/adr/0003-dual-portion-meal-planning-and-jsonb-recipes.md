---
status: accepted
---

# 0003: Dual-Portion Meal Planning and JSONB Recipe Payloads

`MealPlanEntry` separates `cookPortions` (household shopping/cooking batch multiplier in `0.5` increments) from `eatPortions` + `eatUnit` (`por.` | `pcs` | `g` | `ml`, scaling only the member's personal macro log) so cooking for guests or a household never distorts individual nutrition tracking. `Recipe` stores ordered micro-steps (including background timer and dependency metadata), ingredients, and unit conversions in PostgreSQL `JSONB` columns rather than deeply normalized step/ingredient join tables, keeping step-scoped cooking reads atomic and schema evolution low-friction.
