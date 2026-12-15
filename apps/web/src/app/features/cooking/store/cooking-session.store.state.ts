import { HttpErrorResponse } from '@angular/common/http';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { RecipeResponse } from '@kajet/shared-contracts';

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
    recipe: null,
    isLoading: true,
    error: null,
    cookPortions: launchCookPortions ?? stored.cookPortions,
    currentStepIndex: stored.currentStepIndex,
    returnStepIndex: stored.returnStepIndex,
    completedStepIds: [...stored.completedStepIds],
    autoCompletedStepIds: [...stored.autoCompletedStepIds],
    isAllStepsOpen: false,
    timers: { ...stored.timers },
    isMuted: stored.isMuted,
    nowMs: Date.now(),
  };
}

/** State patch for a fresh launch: everything resets, timers and completions start empty. */
export function freshLaunchPatch(cookPortions: number | null): Partial<CookingSessionState> {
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
