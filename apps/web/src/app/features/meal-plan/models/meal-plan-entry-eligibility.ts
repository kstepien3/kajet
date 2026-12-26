import type { MealPlanEntryResponse } from '@kajet/shared-contracts';

export function qualifiesAsLighterTarget(entry: MealPlanEntryResponse): boolean {
  return !entry.eatingOut && entry.entryKind === 'recipe' && entry.recipeId !== null && entry.computedMacros !== null;
}
