import type { MealPlanEntryResponse } from '@kajet/shared-contracts';

/**
 * Entry eligibility as a **Lighter Swap** target (issue #73, spec #71 key decision 2): only
 * active Recipe entries — not Eating Out, owning a Recipe, and carrying computed macros.
 * Quick Kcal and Compound Meal entries have no per-portion swap semantics here.
 */
export function qualifiesAsLighterTarget(entry: MealPlanEntryResponse): boolean {
  return !entry.eatingOut && entry.entryKind === 'recipe' && entry.recipeId !== null && entry.computedMacros !== null;
}
