import { marker } from '@jsverse/transloco-keys-manager/marker';
import { parseStepTextSegments, scaleStepIngredients, type StepMentionIngredientInput } from '@kajet/nutrition-engine';
import type { RecipeMicroStep, RecipeResponse } from '@kajet/shared-contracts';

import { toScalableIngredients, toStepTimerMinutes } from '@/features/recipes';

import type { StepDependencyBanner, StepTimerState } from '../../cooking-session.types';
import { distinctStepLabel } from '../../cooking-step-label';
import { stepOrderIndex } from '../../cooking-step-order';
import { formatTimerCountdown } from '../../cooking-timer';
import type {
  DependencyBannerView,
  SheetStepView,
  StepIngredientRow,
  StepTimerCardView,
  TimerPillView,
} from './cooking-mode.types';

// Banner copy is referenced through variables; `marker()` wraps each key for transloco extraction.
// The plain variants drop the "({{label}})" parenthetical for redundant/missing dependency labels.
export const DEPENDENCY_BANNER_KEYS = {
  labeled: marker('COOKING.DEPENDENCY_BANNER'),
  labeledWithTimer: marker('COOKING.DEPENDENCY_BANNER_WITH_TIMER'),
  plain: marker('COOKING.DEPENDENCY_BANNER_PLAIN'),
  plainWithTimer: marker('COOKING.DEPENDENCY_BANNER_PLAIN_WITH_TIMER'),
};

/**
 * Shared formatter for Step Dependency copy: selects the labeled or plain key and interpolates the
 * dependency step number, optional label, and optional formatted countdown.
 */
export function formatDependencyCopy(params: {
  readonly number: number;
  readonly label: string;
  readonly remainingSeconds: number | null;
  readonly target?: number;
  readonly keys: { readonly labeled: string; readonly plain: string };
  readonly translate: (key: string, params: Record<string, string | number>) => string;
}): string {
  const key = params.label.length > 0 ? params.keys.labeled : params.keys.plain;
  return params.translate(key, {
    number: params.number,
    label: params.label,
    remaining: params.remainingSeconds === null ? '' : formatTimerCountdown(params.remainingSeconds),
    ...(params.target === undefined ? {} : { target: params.target }),
  });
}

/**
 * The translated, render-ready Step Dependency banner for the store's banner data: the timer
 * variant only when the dependency countdown is live, and the plain copy (no "({{label}})"
 * parenthetical) when the dependency label is empty or repeats its default step name.
 */
export function buildDependencyBannerView(
  banner: StepDependencyBanner,
  label: string,
  keys: { labeled: string; labeledWithTimer: string; plain: string; plainWithTimer: string },
  translate: (key: string, params: Record<string, string | number>) => string
): DependencyBannerView {
  const remainingSeconds = banner.remainingSeconds;
  const text = formatDependencyCopy({
    number: banner.dependencyStepNumber,
    label,
    remainingSeconds,
    keys:
      remainingSeconds === null
        ? { labeled: keys.labeled, plain: keys.plain }
        : { labeled: keys.labeledWithTimer, plain: keys.plainWithTimer },
    translate,
  });
  return {
    dependencyStepIndex: banner.dependencyStepIndex,
    dependencyStepNumber: banner.dependencyStepNumber,
    text,
  };
}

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

/** Read-only rows for the "All steps" modal: every step with its parsed segments and timer badge. */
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
    // Redundant default-style labels are dropped here; the modal renders the "Step N" fallback
    // title itself so a row never starts with an orphaned timer pill.
    label: distinctStepLabel(step.label, index + 1),
    timerMinutes: toStepTimerMinutes(step.timerSeconds),
    isDone: doneIds.includes(step.id),
    segments: parseStepTextSegments(step.stepText, mentionInputs, scaleFactor, fallbackName),
  }));
}

/**
 * The countdown card view for a step carrying `timerSeconds`: the live countdown plus the
 * finished/started flags the two action rows gate on. `remainingSeconds` is the store-derived
 * live value (frozen while paused).
 */
export function buildStepTimerCardView(
  step: RecipeMicroStep,
  timer: StepTimerState | null,
  remainingSeconds: number
): StepTimerCardView {
  return {
    stepId: step.id,
    countdown: formatTimerCountdown(remainingSeconds),
    isRunning: timer?.isRunning ?? false,
    hasStarted: timer !== null,
    isFinished: timer?.isFinished ?? false,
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
  const orderOf = (stepId: string): number => stepOrderIndex(args.steps, stepId);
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
