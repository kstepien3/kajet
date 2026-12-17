import { isSafeReturnUrl } from '@/core/auth';
import { RecipesPaths } from '@/features/recipes';

import { hasActiveTimers } from './cooking-session.record';
import type { PersistedCookingSession } from './cooking-session.types';

export interface CookingLaunchInputs {
  /** Cook Portions handed over by Kartka z Kajetu; `null` means "default to the recipe's base servings". */
  readonly cookPortions: number | null;
  /** Validated origin path for Close / Finish! / error exit, defaulting to the recipe's Kartka. */
  readonly returnTo: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readCookPortions(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Resolves Cooking Mode launch inputs from Angular Router navigation state (`history.state`),
 * keeping the `/cook/:id` URL free of query params. Invalid or missing values fall back to the
 * recipe's base servings and a safe `/recipes/:id` return target.
 */
export function resolveCookingLaunchInputs(rawState: unknown, recipeId: string): CookingLaunchInputs {
  const defaultReturnTo = `/${RecipesPaths.ROOT}/${recipeId}`;
  if (!isRecord(rawState)) {
    return { cookPortions: null, returnTo: defaultReturnTo };
  }

  const rawReturnTo = rawState['returnTo'];
  const returnTo = typeof rawReturnTo === 'string' && isSafeReturnUrl(rawReturnTo) ? rawReturnTo : defaultReturnTo;

  return { cookPortions: readCookPortions(rawState['cookPortions']), returnTo };
}

/**
 * What Cooking Mode should do with a launch for `recipeId` given the persisted single session:
 * - `resume`: restore the stored session (F5 reload, direct visit, `"Resume cooking"`, or a
 *   same-recipe launch — different Cook Portions update in place, keeping progress);
 * - `fresh`: start a new session without asking (no stored session, or an idle session of
 *   another recipe);
 * - `confirm-replace`: another recipe holds active timers — confirm before discarding them;
 * - `confirm-restart`: the same recipe holds active timers and the launch brings different
 *   Cook Portions — confirm before restarting the session.
 */
export type SessionLaunchAction = 'resume' | 'fresh' | 'confirm-replace' | 'confirm-restart';

export function resolveSessionLaunchAction(
  stored: PersistedCookingSession | null,
  recipeId: string,
  launchCookPortions: number | null
): SessionLaunchAction {
  if (!stored) return 'fresh';

  if (stored.activeRecipeId !== recipeId) {
    return hasActiveTimers(stored) ? 'confirm-replace' : 'fresh';
  }

  // Same recipe: a reload, direct visit, or `"Resume cooking"` launch resumes. A different portion
  // count updates Cook Portions in place — but only after confirmation while timers are active.
  if (launchCookPortions === null || launchCookPortions === stored.cookPortions) return 'resume';
  return hasActiveTimers(stored) ? 'confirm-restart' : 'resume';
}
