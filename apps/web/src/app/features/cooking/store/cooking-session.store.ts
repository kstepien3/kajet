import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { RecipeResponse } from '@kajet/shared-contracts';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { pipe, switchMap, tap } from 'rxjs';

import { signalStoreDevtools } from '@/core/devtools';
import { RecipesApiService } from '@/features/recipes';

interface CookingSessionState {
  recipe: RecipeResponse | null;
  isLoading: boolean;
  error: string | null;
  cookPortions: number | null;
  currentStepIndex: number;
  returnStepIndex: number | null;
  completedStepIds: readonly string[];
  isAllStepsOpen: boolean;
}

const initialState: CookingSessionState = {
  recipe: null,
  isLoading: false,
  error: null,
  cookPortions: null,
  currentStepIndex: 0,
  returnStepIndex: null,
  completedStepIds: [],
  isAllStepsOpen: false,
};

/** Maps a recipe fetch rejection to an i18n key; raw server text is never surfaced to the user. */
function resolveCookingErrorKey(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 404) return marker('ERRORS.RECIPE_NOT_FOUND');
    if (err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504) {
      return marker('ERRORS.SERVICE_UNAVAILABLE');
    }
  }
  return marker('ERRORS.RECIPE_LOAD_FAILED');
}

export const CookingSessionStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ recipe, cookPortions, currentStepIndex, error }) => {
    const steps = computed(() => {
      const current = recipe();
      return current ? [...current.steps].sort((a, b) => a.order - b.order) : [];
    });
    const effectivePortions = computed(() => {
      const current = recipe();
      return cookPortions() ?? current?.baseServings ?? 1;
    });

    return {
      steps,
      effectivePortions,
      scaleFactor: computed(() => {
        const current = recipe();
        if (!current || current.baseServings <= 0) return 1;
        return effectivePortions() / current.baseServings;
      }),
      totalSteps: computed(() => steps().length),
      currentStep: computed(() => steps()[currentStepIndex()] ?? null),
      currentStepId: computed(() => steps()[currentStepIndex()]?.id ?? null),
      isFirstStep: computed(() => currentStepIndex() === 0),
      isLastStep: computed(() => steps().length > 0 && currentStepIndex() >= steps().length - 1),
      // A 404 means the default returnTo (/recipes/:id) points at the missing recipe too.
      isRecipeMissing: computed(() => error() === marker('ERRORS.RECIPE_NOT_FOUND')),
    };
  }),
  withMethods((store, recipesApi = inject(RecipesApiService)) => {
    const startSession = rxMethod<{ recipeId: string; cookPortions: number | null }>(
      pipe(
        tap(({ cookPortions }) =>
          patchState(store, {
            recipe: null,
            isLoading: true,
            error: null,
            cookPortions,
            currentStepIndex: 0,
            returnStepIndex: null,
            completedStepIds: [],
            isAllStepsOpen: false,
          })
        ),
        switchMap(({ recipeId }) =>
          recipesApi.getById(recipeId).pipe(
            tapResponse({
              next: recipe =>
                patchState(store, {
                  recipe,
                  isLoading: false,
                  error: null,
                  cookPortions: store.cookPortions() ?? recipe.baseServings,
                }),
              error: err =>
                patchState(store, {
                  recipe: null,
                  isLoading: false,
                  error: resolveCookingErrorKey(err),
                }),
            })
          )
        )
      )
    );

    return {
      startSession,

      /** Jump to a step via the progress strip, recording the origin step for "Back to Step X". */
      goToStep(index: number): void {
        const total = store.recipe()?.steps.length ?? 0;
        if (total === 0 || index < 0 || index >= total) return;

        const current = store.currentStepIndex();
        if (index === current) return;

        const returnIndex = store.returnStepIndex();
        if (returnIndex !== null && index === returnIndex) {
          patchState(store, { currentStepIndex: index, returnStepIndex: null });
          return;
        }

        patchState(store, { currentStepIndex: index, returnStepIndex: returnIndex ?? current });
      },

      /** Return to the step recorded before a non-sequential jump. */
      returnToStep(): void {
        const returnIndex = store.returnStepIndex();
        if (returnIndex === null) return;
        patchState(store, { currentStepIndex: returnIndex, returnStepIndex: null });
      },

      next(): void {
        const total = store.recipe()?.steps.length ?? 0;
        const current = store.currentStepIndex();
        if (total === 0 || current >= total - 1) return;

        // Prototype behavior (revised #36 story 12): leaving a step marks it complete.
        const leavingId = store.currentStepId();
        const done = store.completedStepIds();
        patchState(store, {
          currentStepIndex: current + 1,
          returnStepIndex: null,
          completedStepIds: leavingId !== null && !done.includes(leavingId) ? [...done, leavingId] : done,
        });
      },

      previous(): void {
        const current = store.currentStepIndex();
        if (current <= 0) return;
        patchState(store, { currentStepIndex: current - 1, returnStepIndex: null });
      },

      openAllSteps(): void {
        patchState(store, { isAllStepsOpen: true });
      },

      closeAllSteps(): void {
        patchState(store, { isAllStepsOpen: false });
      },
    };
  }),
  withHooks({
    onInit(store) {
      signalStoreDevtools('CookingSessionStore', store);
    },
  })
);
