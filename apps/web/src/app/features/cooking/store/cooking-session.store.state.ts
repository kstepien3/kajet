import { HttpErrorResponse } from '@angular/common/http';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { RecipeResponse } from '@kajet/shared-contracts';

import { hasActiveTimerStates } from '../cooking-session.record';
import type { PersistedCookingSession, StepTimerState } from '../cooking-session.types';

export interface CookingSessionState {
  recipe: RecipeResponse | null;
  isLoading: boolean;
  error: string | null;
  cookPortions: number | null;
  currentStepIndex: number;
  returnStepIndex: number | null;
  completedStepIds: readonly string[];
  /** Steps completed solely by timer expiry; `Reset` un-marks completion only for these. */
  autoCompletedStepIds: readonly string[];
  isAllStepsOpen: boolean;
  timers: Readonly<Record<string, StepTimerState>>;
  isMuted: boolean;
  /** Ticked once per second while any timer runs; drives live countdowns without state churn. */
  nowMs: number;
}

/** How a launch treats the persisted single session: restore it or start fresh. */
export type CookingSessionLaunchMode = 'resume' | 'fresh';

export const initialCookingSessionState: CookingSessionState = {
  recipe: null,
  isLoading: false,
  error: null,
  cookPortions: null,
  currentStepIndex: 0,
  returnStepIndex: null,
  completedStepIds: [],
  autoCompletedStepIds: [],
  isAllStepsOpen: false,
  timers: {},
  isMuted: false,
  nowMs: Date.now(),
};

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
    returnStepIndex: null,
    completedStepIds: [],
    autoCompletedStepIds: [],
    isAllStepsOpen: false,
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
    returnStepIndex: stored.returnStepIndex,
    completedStepIds: [...stored.completedStepIds],
    autoCompletedStepIds: [...stored.autoCompletedStepIds],
    timers: { ...stored.timers },
    isMuted: stored.isMuted,
  };
}

/** State patch for a fresh launch: everything resets, timers and completions start empty. */
export function freshLaunchPatch(cookPortions: number | null): Partial<CookingSessionState> {
  return baseLaunchPatch(cookPortions);
}

/** The launch commit: what to persist away, and the state patch to apply. */
export interface LaunchCommit {
  readonly clearStoredSession: boolean;
  readonly patch: Partial<CookingSessionState>;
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

/**
 * Drops restored timers/completions whose steps vanished from the recipe and clamps the step
 * indexes to it. A no-op for fresh sessions; sanitizes restored ones. `store` is the
 * CookingSessionStore itself (signal accessors), so the restored values are read exactly once
 * at validation time.
 */
export function validateRestoredSession(
  recipe: RecipeResponse,
  store: {
    timers: () => Readonly<Record<string, StepTimerState>>;
    completedStepIds: () => readonly string[];
    autoCompletedStepIds: () => readonly string[];
    currentStepIndex: () => number;
    returnStepIndex: () => number | null;
  }
): Partial<CookingSessionState> {
  const steps = [...recipe.steps].sort((a, b) => a.order - b.order);
  const validStepIds = new Set(steps.map(step => step.id));
  const timers: Record<string, StepTimerState> = {};
  for (const [stepId, timer] of Object.entries(store.timers())) {
    if (validStepIds.has(stepId)) timers[stepId] = timer;
  }
  const lastIndex = Math.max(0, steps.length - 1);
  const returnIndex = store.returnStepIndex();
  return {
    timers,
    completedStepIds: store.completedStepIds().filter(stepId => validStepIds.has(stepId)),
    autoCompletedStepIds: store.autoCompletedStepIds().filter(stepId => validStepIds.has(stepId)),
    currentStepIndex: Math.min(store.currentStepIndex(), lastIndex),
    returnStepIndex: returnIndex === null ? null : Math.min(returnIndex, lastIndex),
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
