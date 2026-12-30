import { HttpErrorResponse } from '@angular/common/http';
import { marker } from '@jsverse/transloco-keys-manager/marker';

import type { RecipeMicroStep, RecipeResponse } from '@kajet/shared-contracts';

import { hasActiveTimerStates } from '../cooking-session.record';
import type {
  PersistedCookingSession,
  StepDependencyBanner,
  StepDependencyGate,
  StepTimerState,
} from '../cooking-session.types';
import { remainingSecondsFor } from '../cooking-timer';

export interface CookingSessionState {
  recipe: RecipeResponse | null;
  isLoading: boolean;
  error: string | null;
  cookPortions: number | null;
  currentStepIndex: number;
  completedStepIds: readonly string[];
  /** Steps completed solely by timer expiry; `Reset` un-marks completion only for these. */
  autoCompletedStepIds: readonly string[];
  /** Dependent steps whose open Step Dependency the cook acknowledged ("Continue anyway"). */
  acknowledgedDependencyStepIds: readonly string[];
  timers: Readonly<Record<string, StepTimerState>>;
  isMuted: boolean;
  /** Ticked once per second while any timer runs; drives live countdowns without state churn. */
  nowMs: number;
}

/** How a launch treats the persisted single session: restore it or start fresh. */
export type CookingSessionLaunchMode = 'resume' | 'fresh';

/** Input of `startSession`, resolved by the view through `resolveSessionLaunchAction` (cooking-launch.ts). */
export interface CookingSessionLaunchInput {
  recipeId: string;
  cookPortions: number | null;
  mode: CookingSessionLaunchMode;
}

export const initialCookingSessionState: CookingSessionState = {
  recipe: null,
  isLoading: false,
  error: null,
  cookPortions: null,
  currentStepIndex: 0,
  completedStepIds: [],
  autoCompletedStepIds: [],
  acknowledgedDependencyStepIds: [],
  timers: {},
  isMuted: false,
  nowMs: Date.now(),
};

/** The recipe's steps in canonical `order` sequence, or empty when no recipe is loaded. */
export function sortedSteps(recipe: RecipeResponse | null): RecipeMicroStep[] {
  return recipe ? [...recipe.steps].sort((a, b) => a.order - b.order) : [];
}

/** Cook Portions for scaling: the current portions, else the recipe's base servings. */
export function effectivePortionCount(cookPortions: number | null, recipe: RecipeResponse | null): number {
  return cookPortions ?? recipe?.baseServings ?? 1;
}

/** Portions divided by base servings; 1 when the base is unknown or non-positive. */
export function scaleFactorFor(effectivePortions: number, baseServings: number): number {
  return baseServings <= 0 ? 1 : effectivePortions / baseServings;
}

/**
 * Non-blocking Step Dependency info for the CURRENT step: its `dependsOnStepId` dependency while
 * incomplete. `null` when the step has no dependency, the dependency step is completed,
 * or it is not among the steps; the countdown rides the `nowMs` tick.
 */
export function dependencyBannerFor(params: {
  readonly steps: readonly RecipeMicroStep[];
  readonly currentStepIndex: number;
  readonly completedStepIds: readonly string[];
  readonly timers: Readonly<Record<string, StepTimerState>>;
  readonly nowMs: number;
}): StepDependencyBanner | null {
  const dependencyStepId = params.steps[params.currentStepIndex]?.dependsOnStepId;
  if (!dependencyStepId || params.completedStepIds.includes(dependencyStepId)) return null;
  const dependencyStepIndex = params.steps.findIndex(step => step.id === dependencyStepId);
  if (dependencyStepIndex < 0) return null;
  const timer = params.timers[dependencyStepId];
  return {
    dependencyStepId,
    dependencyStepIndex,
    dependencyStepNumber: dependencyStepIndex + 1,
    remainingSeconds: timer && !timer.isFinished ? remainingSecondsFor(timer, params.nowMs) : null,
  };
}

/**
 * The soft forward-entry gate for the step at `index`: non-null only when the TARGET step's
 * `dependsOnStepId` dependency is incomplete, its timer is ACTIVELY RUNNING, and the dependency
 * is not yet acknowledged. The view owns the dialog; this stays pure data.
 */
export function dependencyGateFor(params: {
  readonly steps: readonly RecipeMicroStep[];
  readonly index: number;
  readonly completedStepIds: readonly string[];
  readonly acknowledgedDependencyStepIds: readonly string[];
  readonly timers: Readonly<Record<string, StepTimerState>>;
  readonly nowMs: number;
}): StepDependencyGate | null {
  const target = params.steps[params.index];
  const dependencyStepId = target?.dependsOnStepId;
  if (!dependencyStepId) return null;
  if (params.completedStepIds.includes(dependencyStepId)) return null;
  if (params.acknowledgedDependencyStepIds.includes(target.id)) return null;
  const timer = params.timers[dependencyStepId];
  if (!timer?.isRunning) return null;
  const dependencyStepIndex = params.steps.findIndex(step => step.id === dependencyStepId);
  if (dependencyStepIndex < 0) return null;
  return {
    dependencyStepId,
    dependencyStepIndex,
    dependencyStepNumber: dependencyStepIndex + 1,
    remainingSeconds: remainingSecondsFor(timer, params.nowMs),
    targetStepId: target.id,
    targetStepNumber: params.index + 1,
  };
}

/** Comparison token for the 404 error state; the key stays discoverable via the literal `marker()` below. */
export const RECIPE_NOT_FOUND_ERROR_KEY = 'ERRORS.RECIPE_NOT_FOUND';

/** The launch commit: what to persist away, and the state patch to apply. */
export interface LaunchCommit {
  readonly clearStoredSession: boolean;
  readonly patch: Partial<CookingSessionState>;
}

/** Signal-accessor view of the state `toPersistedSession` snapshots (the store satisfies it). */
export interface PersistedSessionSources {
  cookPortions: () => number | null;
  currentStepIndex: () => number;
  completedStepIds: () => readonly string[];
  autoCompletedStepIds: () => readonly string[];
  acknowledgedDependencyStepIds: () => readonly string[];
  timers: () => Readonly<Record<string, StepTimerState>>;
  isMuted: () => boolean;
}

/** Signal-accessor view of the state `validateRestoredSession` sanitizes (the store satisfies it). */
export interface RestoredSessionSources {
  currentStepIndex: () => number;
  completedStepIds: () => readonly string[];
  autoCompletedStepIds: () => readonly string[];
  acknowledgedDependencyStepIds: () => readonly string[];
  timers: () => Readonly<Record<string, StepTimerState>>;
}

/** Maps a recipe fetch rejection to an i18n key; raw server text is never surfaced to the user. */
export function resolveCookingErrorKey(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 404) return marker('ERRORS.RECIPE_NOT_FOUND');
    if (err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504) {
      return marker('ERRORS.SERVICE_UNAVAILABLE');
    }
  }
  return marker('ERRORS.RECIPE_LOAD_FAILED');
}

export function mergeIds(existing: readonly string[], additions: readonly string[]): readonly string[] {
  const merged = [...existing];
  for (const id of additions) {
    if (!merged.includes(id)) merged.push(id);
  }
  return merged;
}

/** Shared base of both launch patches: recipe pending, nothing completed, no timers. */
function baseLaunchPatch(cookPortions: number | null): Partial<CookingSessionState> {
  return {
    recipe: null,
    isLoading: true,
    error: null,
    cookPortions,
    currentStepIndex: 0,
    completedStepIds: [],
    autoCompletedStepIds: [],
    acknowledgedDependencyStepIds: [],
    timers: {},
    isMuted: false,
    nowMs: Date.now(),
  };
}

/**
 * State patch that restores the persisted session for a matching-recipe launch (F5 reload, direct
 * visit, or `"Resume cooking"`). A launch that brings Cook Portions (Kartka z Kajetu stepper)
 * updates them in place, keeping progress; `null` keeps the stored portions.
 */
export function resumeLaunchPatch(
  stored: PersistedCookingSession,
  launchCookPortions: number | null
): Partial<CookingSessionState> {
  return {
    ...baseLaunchPatch(launchCookPortions ?? stored.cookPortions),
    currentStepIndex: stored.currentStepIndex,
    completedStepIds: [...stored.completedStepIds],
    autoCompletedStepIds: [...stored.autoCompletedStepIds],
    acknowledgedDependencyStepIds: [...stored.acknowledgedDependencyStepIds],
    timers: { ...stored.timers },
    isMuted: stored.isMuted,
  };
}

/** State patch for a fresh launch: everything resets, timers and completions start empty. */
export function freshLaunchPatch(cookPortions: number | null): Partial<CookingSessionState> {
  return baseLaunchPatch(cookPortions);
}

/**
 * Turns the view-resolved launch decision into the store commit. The recipe-id check is an
 * invariant guard (never restore another recipe's session into this launch), not a second
 * decision point. A fresh launch whose stored session still holds active timers (a confirmed
 * Replace/Restart) drops it right away, so a failed recipe fetch cannot resurrect timers the
 * cook already agreed to discard; an idle stored session survives a failed load.
 */
export function resolveLaunchCommit(
  stored: PersistedCookingSession | null,
  mode: CookingSessionLaunchMode,
  recipeId: string,
  cookPortions: number | null
): LaunchCommit {
  const resuming = mode === 'resume' && stored !== null && stored.activeRecipeId === recipeId;
  return {
    clearStoredSession: mode === 'fresh' && stored !== null && hasActiveTimerStates(stored.timers),
    patch: resuming && stored ? resumeLaunchPatch(stored, cookPortions) : freshLaunchPatch(cookPortions),
  };
}

/** Persistence snapshot of the live state for the loaded recipe. */
export function toPersistedSession(recipe: RecipeResponse, state: PersistedSessionSources): PersistedCookingSession {
  return {
    version: 1,
    activeRecipeId: recipe.id,
    cookPortions: state.cookPortions() ?? recipe.baseServings,
    currentStepIndex: state.currentStepIndex(),
    completedStepIds: [...state.completedStepIds()],
    autoCompletedStepIds: [...state.autoCompletedStepIds()],
    acknowledgedDependencyStepIds: [...state.acknowledgedDependencyStepIds()],
    timers: { ...state.timers() },
    isMuted: state.isMuted(),
  };
}

/**
 * Drops restored timers/completions whose steps vanished from the recipe and clamps the step
 * indexes to it. A no-op for fresh sessions; sanitizes restored ones. `store` is the
 * CookingSessionStore itself (signal accessors), so the restored values are read exactly once
 * at validation time.
 */
export function validateRestoredSession(
  recipe: RecipeResponse,
  store: RestoredSessionSources
): Partial<CookingSessionState> {
  const steps = [...recipe.steps].sort((a, b) => a.order - b.order);
  const validStepIds = new Set(steps.map(step => step.id));
  const timers: Record<string, StepTimerState> = {};
  for (const [stepId, timer] of Object.entries(store.timers())) {
    if (validStepIds.has(stepId)) timers[stepId] = timer;
  }
  const lastIndex = Math.max(0, steps.length - 1);
  return {
    timers,
    completedStepIds: store.completedStepIds().filter(stepId => validStepIds.has(stepId)),
    autoCompletedStepIds: store.autoCompletedStepIds().filter(stepId => validStepIds.has(stepId)),
    acknowledgedDependencyStepIds: store.acknowledgedDependencyStepIds().filter(stepId => validStepIds.has(stepId)),
    currentStepIndex: Math.min(store.currentStepIndex(), lastIndex),
  };
}

/**
 * State patch for a successfully loaded recipe: the load state clears, Cook Portions keep their
 * launch value or fall back to base servings, and the restored session is validated against it.
 */
export function loadedSessionPatch(
  recipe: RecipeResponse,
  currentCookPortions: number | null,
  store: RestoredSessionSources
): Partial<CookingSessionState> {
  return {
    recipe,
    isLoading: false,
    error: null,
    cookPortions: currentCookPortions ?? recipe.baseServings,
    ...validateRestoredSession(recipe, store),
  };
}

/**
 * Drops a step's timer-expiry completion from both completion lists — shared by `Reset` and by
 * restarting an expired timer, so a fresh round never shows the step checked while it runs.
 * A step completed via `Next` (not in `autoCompletedStepIds`) is left untouched.
 */
export function unmarkExpiryCompletion(
  stepId: string,
  completedStepIds: readonly string[],
  autoCompletedStepIds: readonly string[]
): { completedStepIds: readonly string[]; autoCompletedStepIds: readonly string[] } {
  if (!autoCompletedStepIds.includes(stepId)) return { completedStepIds, autoCompletedStepIds };
  return {
    completedStepIds: completedStepIds.filter(id => id !== stepId),
    autoCompletedStepIds: autoCompletedStepIds.filter(id => id !== stepId),
  };
}

/**
 * Picks the transloco key and params for the expiry-batch toast: a single finished step uses the
 * singular `TIMER_FINISHED` key, multiple ones join their labels with `Intl.ListFormat` for `lang`.
 */
export function expiryToastParams(
  labels: readonly string[],
  lang: string
): { key: string; params: Record<string, unknown> } {
  return labels.length === 1
    ? { key: marker('COOKING.TIMER_FINISHED'), params: { label: labels[0] } }
    : { key: marker('COOKING.TIMERS_FINISHED'), params: { labels: new Intl.ListFormat(lang).format(labels) } };
}
