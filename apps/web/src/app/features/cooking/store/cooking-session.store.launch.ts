import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { RecipeResponse } from '@kajet/shared-contracts';
import { tapResponse } from '@ngrx/operators';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { pipe, switchMap, tap } from 'rxjs';

import type { RecipesApiService } from '@/features/recipes';

import type { StepTimerState } from '../cooking-session.types';
import { overdueStepIds } from '../cooking-timer';
import type { CookingSessionStorageService } from '../services/cooking-session-storage.service';
import {
  type CookingSessionLaunchInput,
  type CookingSessionState,
  failedLoadPatch,
  loadedSessionPatch,
  resolveCookingErrorKey,
  resolveLaunchCommit,
  type RestoredSessionSources,
} from './cooking-session.store.state';

interface StartSessionDeps {
  readonly store: RestoredSessionSources & {
    readonly cookPortions: () => number | null;
    readonly timers: () => Readonly<Record<string, StepTimerState>>;
  };
  readonly recipesApi: RecipesApiService;
  readonly storage: CookingSessionStorageService;
  readonly patch: (partial: Partial<CookingSessionState>) => void;
  readonly stopTicking: () => void;
  readonly ensureTicking: () => void;
  readonly persist: () => void;
  readonly expireSilently: (stepIds: readonly string[]) => void;
}

/** Factory for `CookingSessionStore.startSession`: resolves stored state, fetches recipe, and recovers overdue timers. */
export function createStartSession(deps: StartSessionDeps): ReturnType<typeof rxMethod<CookingSessionLaunchInput>> {
  return rxMethod<CookingSessionLaunchInput>(
    pipe(
      tap(({ recipeId, cookPortions, mode }) => {
        deps.stopTicking();
        const commit = resolveLaunchCommit(deps.storage.read(), mode, recipeId, cookPortions);
        if (commit.clearStoredSession) deps.storage.clear();
        deps.patch(commit.patch);
      }),
      switchMap(({ recipeId }) =>
        deps.recipesApi.getById(recipeId).pipe(
          tapResponse({
            next: (recipe: RecipeResponse) => {
              deps.patch(loadedSessionPatch(recipe, deps.store.cookPortions(), deps.store));

              const expired = overdueStepIds(deps.store.timers(), Date.now());
              if (expired.length > 0) {
                // Reload recovery: overdue timers finish silently (pill + toast, never a stale chime).
                deps.expireSilently(expired);
              } else {
                deps.persist();
              }
              deps.ensureTicking();
            },
            error: err => {
              deps.stopTicking();
              const errorKey = resolveCookingErrorKey(err);
              deps.patch(failedLoadPatch(errorKey));
              // A missing/deleted recipe clears its stale persisted session.
              if (errorKey === marker('ERRORS.RECIPE_NOT_FOUND')) {
                const stored = deps.storage.read();
                if (stored?.activeRecipeId === recipeId) deps.storage.clear();
              }
            },
          })
        )
      )
    )
  );
}
