import { marker } from '@jsverse/transloco-keys-manager/marker';

import type { ScalableIngredient, StepMentionIngredientInput } from '@kajet/nutrition-engine';
import type { RecipeIngredient } from '@kajet/shared-contracts';

import { UNIT_LABEL_KEYS } from './recipe-editor.meta';

/** Resolves a recipe ingredient's display label with a translated fallback when unnamed. */
export function resolveIngredientDisplayName(ingredient: RecipeIngredient, fallbackName: string): string {
  return ingredient.customName ?? ingredient.productId ?? fallbackName;
}

/** Maps recipe ingredients into the framework-free nutrition-engine input shape. */
export function toScalableIngredients(
  ingredients: readonly RecipeIngredient[],
  fallbackName: string
): ScalableIngredient[] {
  return ingredients.map(ingredient => ({
    id: ingredient.id,
    productId: ingredient.productId,
    name: resolveIngredientDisplayName(ingredient, fallbackName),
    quantity: ingredient.quantity,
    unit: ingredient.unit,
    aisle: ingredient.aisle,
    optional: ingredient.optional,
  }));
}

/** Maps recipe ingredients into inline step-mention formatting inputs with translated units. */
export function toStepMentionIngredients(
  ingredients: readonly RecipeIngredient[],
  translate: (key: string) => string
): StepMentionIngredientInput[] {
  const fallbackName = translate(marker('RECIPES.INGREDIENT_FALLBACK'));
  return ingredients.map(ingredient => ({
    id: ingredient.id,
    name: resolveIngredientDisplayName(ingredient, fallbackName),
    unit: ingredient.unit,
    unitLabel: translate(UNIT_LABEL_KEYS[ingredient.unit]),
  }));
}

/** Converts optional step duration in seconds to rounded whole minutes (minimum 1 minute). */
export function toStepTimerMinutes(timerSeconds: number | undefined): number | null {
  return timerSeconds !== undefined ? Math.max(1, Math.round(timerSeconds / 60)) : null;
}
