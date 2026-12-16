import { parseStepTextSegments, scaleStepIngredients, type StepMentionIngredientInput } from '@kajet/nutrition-engine';
import type { RecipeMicroStep, RecipeResponse } from '@kajet/shared-contracts';

import { toScalableIngredients, toStepTimerMinutes } from '@/features/recipes';

import type { StepTimerState } from '../../cooking-session.types';
import { formatTimerCountdown, timerAdjustmentAvailability } from '../../cooking-timer';
import type { SheetStepView, StepIngredientRow, StepTimerCardView, TimerPillView } from './cooking-mode.types';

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
  scaleFactor: number;
  doneIds: readonly string[];
  mentionInputs: readonly StepMentionIngredientInput[];
  fallbackName: string;
}): readonly SheetStepView[] {
  const { steps, scaleFactor, doneIds, mentionInputs, fallbackName } = args;
  return steps.map((step, index) => ({
    id: step.id,
    number: index + 1,
    label: step.label,
    timerMinutes: toStepTimerMinutes(step.timerSeconds),
    isDone: doneIds.includes(step.id),
    segments: parseStepTextSegments(step.stepText, mentionInputs, scaleFactor, fallbackName),
  }));
}

/**
 * The countdown card view for a step carrying `timerSeconds`: the live countdown plus the
 * ±1 min gating. `remainingSeconds` is the store-derived live value (frozen while paused);
 * the availability gates only matter once the timer has started.
 */
export function buildStepTimerCardView(
  step: RecipeMicroStep,
  timer: StepTimerState | null,
  remainingSeconds: number
): StepTimerCardView {
  const availability = timer ? timerAdjustmentAvailability(remainingSeconds, step.timerSeconds ?? 0) : null;
  return {
    stepId: step.id,
    countdown: formatTimerCountdown(remainingSeconds),
    isRunning: timer?.isRunning ?? false,
    hasStarted: timer !== null,
    isFinished: timer?.isFinished ?? false,
    canSubtractMinute: availability?.canSubtract ?? false,
    canAddMinute: availability?.canAdd ?? false,
  };
}

/** Background Timer bar pills ordered by step, with live countdowns and step labels. */
export function buildTimerPillViews(args: {
  timers: Readonly<Record<string, StepTimerState>>;
  steps: readonly RecipeMicroStep[];
  remainingFor: (timer: StepTimerState) => number;
  labelFor: (stepId: string) => string;
}): readonly TimerPillView[] {
  const entries = Object.values(args.timers);
  if (entries.length === 0) return [];
  const orderOf = (stepId: string): number => {
    const index = args.steps.findIndex(step => step.id === stepId);
    return index < 0 ? Number.MAX_SAFE_INTEGER : index;
  };
  return entries
    .slice()
    .sort((a, b) => orderOf(a.stepId) - orderOf(b.stepId))
    .map(timer => {
      const index = args.steps.findIndex(step => step.id === timer.stepId);
      return {
        stepId: timer.stepId,
        stepNumber: index + 1,
        label: args.labelFor(timer.stepId),
        countdown: formatTimerCountdown(args.remainingFor(timer)),
        isRunning: timer.isRunning,
        isFinished: timer.isFinished,
        isAcknowledged: timer.isAcknowledged,
        isFinishedUnacknowledged: timer.isFinished && !timer.isAcknowledged,
      };
    });
}
