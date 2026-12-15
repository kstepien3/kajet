import { isSafeReturnUrl } from '@/core/auth';
import { RecipesPaths } from '@/features/recipes';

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
