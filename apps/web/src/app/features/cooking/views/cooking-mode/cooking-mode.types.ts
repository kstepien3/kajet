import type { StepTextSegment } from '@kajet/nutrition-engine';
import type { RecipeIngredient } from '@kajet/shared-contracts';

export interface StepIngredientRow {
  readonly id: string;
  readonly name: string;
  readonly quantity: number;
  readonly unit: RecipeIngredient['unit'];
}

export interface StripStepView {
  readonly id: string;
  readonly number: number;
  readonly isDone: boolean;
  readonly isCurrent: boolean;
}

export interface SheetStepView {
  readonly id: string;
  readonly number: number;
  readonly label: string | undefined;
  readonly timerMinutes: number | null;
  readonly isDone: boolean;
  readonly segments: readonly StepTextSegment[];
}
