import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { ZenToastService } from '@ui/toast';

import { signalStoreDevtools } from '@/core/devtools';
import { RecipesApiService } from '@/features/recipes';

import { hasActiveTimerStates } from '../cooking-session.record';
import type { StepDependencyBanner } from '../cooking-session.types';
import { AudioCueService } from '../services/audio-cue.service';
import { CookingSessionStorageService } from '../services/cooking-session-storage.service';
import { type CookingSessionMethodSources, createCookingSessionMethods } from './cooking-session.store.methods';
import {
  dependencyBannerFor,
  effectivePortionCount,
  initialCookingSessionState,
  scaleFactorFor,
  sortedSteps,
} from './cooking-session.store.state';

export const CookingSessionStore = signalStore(
  { providedIn: 'root' },
  withState(initialCookingSessionState),
  withComputed(({ recipe, cookPortions, currentStepIndex, error, timers, completedStepIds, nowMs }) => {
    const steps = computed(() => sortedSteps(recipe()));
    const effectivePortions = computed(() => effectivePortionCount(cookPortions(), recipe()));

    return {
      steps,
      effectivePortions,
      scaleFactor: computed(() => scaleFactorFor(effectivePortions(), recipe()?.baseServings ?? 0)),
      totalSteps: computed(() => steps().length),
      currentStep: computed(() => steps()[currentStepIndex()] ?? null),
      currentStepId: computed(() => steps()[currentStepIndex()]?.id ?? null),
      isFirstStep: computed(() => currentStepIndex() === 0),
      isLastStep: computed(() => steps().length > 0 && currentStepIndex() >= steps().length - 1),
      /** Non-blocking Step Dependency info for the current step; `dependencyBannerFor` owns the rules. */
      dependencyBanner: computed((): StepDependencyBanner | null =>
        dependencyBannerFor({
          steps: steps(),
          currentStepIndex: currentStepIndex(),
          completedStepIds: completedStepIds(),
          timers: timers(),
          nowMs: nowMs(),
        })
      ),
      // A 404 means the default returnTo (/recipes/:id) points at the missing recipe too.
      isRecipeMissing: computed(() => error() === marker('ERRORS.RECIPE_NOT_FOUND')),
      /** True while any timer runs or sits finished-but-unacknowledged (Close/switch guards). */
      hasActiveTimers: computed(() => hasActiveTimerStates(timers())),
      /** The Active Cooking Banner's visibility signal: a cooking session is loaded and not in an error state. */
      hasActiveSession: computed(() => recipe() !== null && error() === null),
    };
  }),
  withMethods((store, recipesApi = inject(RecipesApiService), storage = inject(CookingSessionStorageService)) => {
    const sources: CookingSessionMethodSources = {
      patch: partial => patchState(store, partial),
      recipe: store.recipe,
      steps: store.steps,
      cookPortions: store.cookPortions,
      currentStepIndex: store.currentStepIndex,
      currentStep: store.currentStep,
      completedStepIds: store.completedStepIds,
      autoCompletedStepIds: store.autoCompletedStepIds,
      acknowledgedDependencyStepIds: store.acknowledgedDependencyStepIds,
      timers: store.timers,
      isMuted: store.isMuted,
      isLoading: store.isLoading,
      nowMs: store.nowMs,
    };

    return {
      ...createCookingSessionMethods({
        sources,
        recipesApi,
        storage,
        audioCue: inject(AudioCueService),
        transloco: inject(TranslocoService),
        toast: inject(ZenToastService),
        document: inject(DOCUMENT),
        destroyRef: inject(DestroyRef),
      }),
    };
  }),
  withHooks({
    onInit(store) {
      signalStoreDevtools('CookingSessionStore', store);
    },
  })
);
