import { macrosPer100gFromPortion } from '@kajet/nutrition-engine';
import type { CompoundMealComponent, MacroProfile, RecipeResponse } from '@kajet/shared-contracts';

/**
 * Derives a Recipe-linked component's per-100g macros through the engine's shared
 * `macrosPer100gFromPortion`: `cachedPerPortionMacros` scaled by
 * `100 / unitConversions.gramsPerPortion` — the same derivation the API applies for
 * live `computedMacros`. Returns `null` when either source is missing, so the builder
 * offers inline grams/macros entry with a helper hint instead of blocking.
 */
export function macrosPer100gFromRecipe(recipe: RecipeResponse): MacroProfile | null {
  return macrosPer100gFromPortion(recipe.cachedPerPortionMacros, recipe.unitConversions.gramsPerPortion);
}

/**
 * Resolves per-100g macros for a Compound Meal component: live recipe macros
 * first, then the stored `macrosPer100g` snapshot, then `null`.
 */
export function resolveComponentMacrosPer100g(
  component: CompoundMealComponent,
  recipesById: Readonly<Record<string, RecipeResponse>>
): MacroProfile | null {
  const recipe = component.recipeId ? recipesById[component.recipeId] : undefined;
  return (recipe ? macrosPer100gFromRecipe(recipe) : null) ?? component.macrosPer100g ?? null;
}
