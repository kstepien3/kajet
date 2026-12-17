import type { StepTimerState } from './cooking-session.types';
import { distinctStepLabelFor } from './cooking-step-label';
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
    label: chipLabel(args.steps, mostUrgent.stepId, args.fallbackLabel),
    countdown: formatTimerCountdown(args.remainingFor(mostUrgent)),
    isFinishedUnacknowledged: isUrgentlyFinished(mostUrgent),
  };
}

/** The chip's label: the distinct step label, else the translated "Step N" fallback. */
function chipLabel(
  steps: readonly { readonly id: string; readonly label?: string }[],
  stepId: string,
  fallbackLabel: (stepNumber: number) => string
): string {
  const index = steps.findIndex(step => step.id === stepId);
  const stepNumber = Math.max(index + 1, 1);
  return distinctStepLabelFor(steps, stepId) || fallbackLabel(stepNumber);
}
