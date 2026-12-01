---
status: accepted
---

# 0004: Separate Household Kitchen State from User-Owned Content Sharing and Preserve Shopping Checkmarks

`Household` represents a shared physical kitchen (`ShoppingListItem` and `PantryStaple` require `householdId`), and every `User` receives a default 1-member personal `Household` on signup (stored via `User.activeHouseholdId` so users can also join additional households). By contrast, `Recipe` and personal `Product` records remain primarily user-owned (`ownerUserId`) so future cross-household sharing (e.g., `RecipeCollection` and `ShareGrant` to parents, friends, or dietitians in other households) works without sharing shopping lists or pantries, while `imported` recipes remain private-only. Non-manual `ShoppingListItem` rows carry a deterministic `aggregationKey` (`(household_id, plan_week_start, aggregation_key)` partial unique index) so planner re-aggregation updates quantities and `memberIds` without resetting supermarket `checked` flags, and `PantryStaple` matching checks `productId` then normalized lowercase name.
