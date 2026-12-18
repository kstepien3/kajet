import type { RecipeMicroStep, RecipeResponse } from '@kajet/shared-contracts';

import { CookingPaths } from './cooking.paths';
import type { StepTimerState } from './cooking-session.types';
import { distinctStepLabel, resolveStepDisplayLabel } from './cooking-step-label';
import { stepOrderIndex } from './cooking-step-order';
import { formatTimerCountdown } from './cooking-timer';

/** The Active Cooking Banner's most-urgent Background Timer, ready to render as a chip. */
export interface UrgentTimerChipView {
  readonly stepId: string;
  /** The step's distinct display label (redundant default names dropped), else the "Step N" fallback. */
  readonly label: string;
  /** The timer's remaining time formatted `MM:SS` / `HH:MM:SS`. */
  readonly countdown: string;
  readonly isFinishedUnacknowledged: boolean;
}

/** Input props for `ActiveCookingBanner`, derived from the active cooking session store. */
export interface ActiveCookingBannerView {
  readonly cookLink: readonly string[];
  readonly title: string;
  readonly stepText: string;
  readonly timerChip: UrgentTimerChipView | null;
}

/**
 * Builds the `ActiveCookingBanner` inputs from the active session snapshot, or `null` when no
 * recipe is loaded.
 */
export function buildActiveCookingBannerView(args: {
  readonly recipe: RecipeResponse | null;
  readonly currentStep: RecipeMicroStep | null;
  readonly currentStepIndex: number;
  readonly totalSteps: number;
  readonly timers: Readonly<Record<string, StepTimerState>>;
  readonly steps: readonly RecipeMicroStep[];
  readonly remainingFor: (timer: StepTimerState) => number;
  readonly translate: (key: string, params: Record<string, string | number>) => string;
}): ActiveCookingBannerView | null {
  if (!args.recipe) return null;
  const counter = args.translate('COOKING.STEP_COUNTER', {
    current: args.currentStepIndex + 1,
    total: args.totalSteps,
  });
  const label = args.currentStep ? distinctStepLabel(args.currentStep.label, args.currentStepIndex + 1) : '';
  let stepText = '';
  if (args.currentStep) {
    stepText = label ? `${counter}: ${label}` : counter;
  }
  return {
    cookLink: [`/${CookingPaths.ROOT}`, args.recipe.id],
    title: args.recipe.title,
    stepText,
    timerChip: mostUrgentTimerChip({
      timers: args.timers,
      steps: args.steps,
      remainingFor: args.remainingFor,
      fallbackLabel: number => args.translate('RECIPES.STEP_DEFAULT_LABEL', { number }),
    }),
  };
}

/**
 * Picks the one timer the Active Cooking Banner surfaces: a finished-unacknowledged timer first
 * (earliest step order among several), otherwise the soonest remaining. Paused and
 * acknowledged-finished timers are never urgent — the candidate set mirrors
 * `hasActiveTimerStates`. `null` when no timer needs the cook's attention.
 */
export function mostUrgentTimerChip(args: {
  readonly timers: Readonly<Record<string, StepTimerState>>;
  readonly steps: readonly { readonly id: string; readonly label?: string }[];
  readonly remainingFor: (timer: StepTimerState) => number;
  readonly fallbackLabel: (stepNumber: number) => string;
}): UrgentTimerChipView | null {
  const candidates = Object.values(args.timers).filter(
    timer => timer.isRunning || (timer.isFinished && !timer.isAcknowledged)
  );
  if (candidates.length === 0) return null;

  const isUrgentlyFinished = (timer: StepTimerState): boolean => timer.isFinished && !timer.isAcknowledged;
  const orderOf = (stepId: string): number => stepOrderIndex(args.steps, stepId);

  const finished = candidates.filter(isUrgentlyFinished);
  const pool = finished.length > 0 ? finished : candidates;
  const mostUrgent = pool.reduce((best, timer) => {
    if (finished.length > 0) return orderOf(timer.stepId) < orderOf(best.stepId) ? timer : best;
    const remainingGap = args.remainingFor(timer) - args.remainingFor(best);
    if (remainingGap !== 0) return remainingGap < 0 ? timer : best;
    return orderOf(timer.stepId) < orderOf(best.stepId) ? timer : best;
  });

  return {
    stepId: mostUrgent.stepId,
    label: resolveStepDisplayLabel(args.steps, mostUrgent.stepId, args.fallbackLabel),
    countdown: formatTimerCountdown(args.remainingFor(mostUrgent)),
    isFinishedUnacknowledged: isUrgentlyFinished(mostUrgent),
  };
}
