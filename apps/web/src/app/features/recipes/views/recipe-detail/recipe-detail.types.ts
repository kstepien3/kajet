import type { StepTextSegment } from '@kajet/nutrition-engine';
import type { EatUnit, RecipeIngredient, RecipeMicroStep } from '@kajet/shared-contracts';

export interface ScaledIngredientView {
  readonly id: string;
  readonly name: string;
  readonly quantity: number;
  readonly unit: RecipeIngredient['unit'];
  readonly isStaple: boolean;
  readonly optional: boolean;
  readonly notes?: string;
}

export interface OrderedStepView extends RecipeMicroStep {
  readonly timerMinutes: number | null;
  readonly segments: readonly StepTextSegment[];
}

export interface UnitOption {
  readonly id: EatUnit;
  readonly labelKey: string;
}
