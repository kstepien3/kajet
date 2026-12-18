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
 * The single macro-derivation policy for Compound Meal components (issue #53), shared
 * by the card and the store's `dayMacros`: a recipe-linked component resolves live from
 * the referenced recipe — matching recipe entries and the API response mapper — falling
 * back to the component's stored `macrosPer100g` snapshot when the recipe is unavailable
 * (deleted recipe, missing cache or conversion metadata), and `null` (zero contribution)
 * when neither resolves. Product-linked and ad-hoc components carry their own
 * `macrosPer100g`.
 */
export function resolveComponentMacrosPer100g(
  component: CompoundMealComponent,
  recipesById: Readonly<Record<string, RecipeResponse>>
): MacroProfile | null {
  const recipe = component.recipeId ? recipesById[component.recipeId] : undefined;
  return (recipe ? macrosPer100gFromRecipe(recipe) : null) ?? component.macrosPer100g ?? null;
}
