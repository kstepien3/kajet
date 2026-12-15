import { parseStepTextSegments, scaleStepIngredients, type StepMentionIngredientInput } from '@kajet/nutrition-engine';
import type { RecipeMicroStep, RecipeResponse } from '@kajet/shared-contracts';

import { toScalableIngredients, toStepTimerMinutes } from '@/features/recipes';

import type { SheetStepView, StepIngredientRow } from './cooking-mode.types';

/** Step-scoped ingredient rows for one micro-step, scaled to the cook's portions (#37). */
export function buildStepIngredientRows(
  step: RecipeMicroStep,
  recipe: RecipeResponse,
  portions: number,
  fallbackName: string
): readonly StepIngredientRow[] {
  const scaled = scaleStepIngredients(
    { ingredientIds: step.ingredientIds, stepText: step.stepText },
    toScalableIngredients(recipe.ingredients, fallbackName),
    recipe.baseServings,
    portions
  );
  return scaled.map(item => ({
    id: item.id,
    name: item.name,
    quantity: item.scaledQuantity,
    unit: item.unit,
  }));
}

/** Read-only rows for the "All steps" sheet: every step with its parsed segments and timer badge. */
export function buildSheetStepViews(args: {
  steps: readonly RecipeMicroStep[];
  recipe: RecipeResponse;
  scaleFactor: number;
  doneIds: readonly string[];
  mentionInputs: readonly StepMentionIngredientInput[];
  fallbackName: string;
}): readonly SheetStepView[] {
  const { steps, recipe, scaleFactor, doneIds, mentionInputs, fallbackName } = args;
  return steps.map((step, index) => ({
    id: step.id,
    number: index + 1,
    label: step.label,
    timerMinutes: toStepTimerMinutes(step.timerSeconds),
    isDone: doneIds.includes(step.id),
    segments: parseStepTextSegments(step.stepText, mentionInputs, scaleFactor, fallbackName),
  }));
}
