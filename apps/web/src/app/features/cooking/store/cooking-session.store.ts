import { computed, DestroyRef, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { RecipeResponse } from '@kajet/shared-contracts';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { ZenToastService } from '@ui/toast';
import { pipe, switchMap, tap } from 'rxjs';

import { signalStoreDevtools } from '@/core/devtools';
import { RecipesApiService } from '@/features/recipes';

import { hasActiveTimerStates } from '../cooking-session.record';
import type { PersistedCookingSession, StepTimerState } from '../cooking-session.types';
import {
  expireInTimers,
  hasRunningTimers,
  overdueStepIds,
  pausedTimerState,
  remainingSecondsFor,
  runningTimerState,
} from '../cooking-timer';
import { AudioCueService } from '../services/audio-cue.service';
import { CookingSessionStorageService } from '../services/cooking-session-storage.service';
import {
  type CookingSessionLaunchMode,
  type CookingSessionState,
  freshLaunchPatch,
  initialCookingSessionState,
  mergeIds,
  resolveCookingErrorKey,
  resumeLaunchPatch,
} from './cooking-session.store.state';

export const CookingSessionStore = signalStore(
  { providedIn: 'root' },
  withState(initialCookingSessionState),
  withComputed(({ recipe, cookPortions, currentStepIndex, error, timers }) => {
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
      currentStepTimer: computed(() => {
        const stepId = steps()[currentStepIndex()]?.id;
        return stepId ? (timers()[stepId] ?? null) : null;
      }),
      isFirstStep: computed(() => currentStepIndex() === 0),
      isLastStep: computed(() => steps().length > 0 && currentStepIndex() >= steps().length - 1),
      // A 404 means the default returnTo (/recipes/:id) points at the missing recipe too.
      isRecipeMissing: computed(() => error() === marker('ERRORS.RECIPE_NOT_FOUND')),
      /** True while any timer runs or sits finished-but-unacknowledged (Close/switch guards). */
      hasActiveTimers: computed(() => hasActiveTimerStates(timers())),
    };
  }),
  withMethods((store, recipesApi = inject(RecipesApiService), sessionStore = inject(CookingSessionStorageService)) => {
    const audioCue = inject(AudioCueService);
    const transloco = inject(TranslocoService);
    const toast = inject(ZenToastService);
    const destroyRef = inject(DestroyRef);

    let tickHandle: ReturnType<typeof setInterval> | null = null;

    const stopTicking = (): void => {
      if (tickHandle !== null) {
        clearInterval(tickHandle);
        tickHandle = null;
      }
    };
    destroyRef.onDestroy(stopTicking);

    const ensureTicking = (): void => {
      if (hasRunningTimers(store.timers()) && tickHandle === null) {
        tickHandle = setInterval(onTick, 1000);
      } else if (!hasRunningTimers(store.timers()) && tickHandle !== null) {
        stopTicking();
      }
    };

    const stepLabelFor = (stepId: string): string => {
      const steps = store.steps();
      const index = steps.findIndex(step => step.id === stepId);
      const step = index >= 0 ? steps[index] : undefined;
      return step?.label ?? transloco.translate('RECIPES.STEP_DEFAULT_LABEL', { number: index + 1 });
    };

    const persist = (): void => {
      const recipe = store.recipe();
      if (!recipe) return;
      const session: PersistedCookingSession = {
        version: 1,
        activeRecipeId: recipe.id,
        cookPortions: store.cookPortions() ?? recipe.baseServings,
        currentStepIndex: store.currentStepIndex(),
        returnStepIndex: store.returnStepIndex(),
        completedStepIds: [...store.completedStepIds()],
        autoCompletedStepIds: [...store.autoCompletedStepIds()],
        timers: { ...store.timers() },
        isMuted: store.isMuted(),
      };
      sessionStore.write(session);
    };

    /**
     * Transitions expired timers to `finished`, auto-completes their steps, and alerts once per
     * expiry. `playChime: false` serves reload recovery: overdue timers surface the terracotta
     * pill + toast without replaying a stale chime.
     */
    const expireTimers = (stepIds: readonly string[], options: { playChime: boolean }): void => {
      patchState(store, {
        timers: expireInTimers(store.timers(), stepIds),
        completedStepIds: mergeIds(store.completedStepIds(), stepIds),
        autoCompletedStepIds: mergeIds(store.autoCompletedStepIds(), stepIds),
      });

      if (options.playChime && !store.isMuted()) audioCue.playChime();
      for (const stepId of stepIds) {
        toast.show({
          message: transloco.translate('COOKING.TIMER_FINISHED', { label: stepLabelFor(stepId) }),
          variant: 'success',
        });
      }

      persist();
      ensureTicking();
    };

    const onTick = (): void => {
      patchState(store, { nowMs: Date.now() });
      const expired = overdueStepIds(store.timers(), Date.now());
      if (expired.length > 0) expireTimers(expired, { playChime: true });
      ensureTicking();
    };

    /** Drops restored timers/completions whose steps vanished and clamps indexes to the recipe. */
    const validateRestoredSession = (recipe: RecipeResponse): Partial<CookingSessionState> => {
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
    };

    const startSession = rxMethod<{
      recipeId: string;
      cookPortions: number | null;
      mode?: CookingSessionLaunchMode;
    }>(
      pipe(
        tap(({ recipeId, cookPortions, mode }) => {
          stopTicking();
          const stored = mode === 'fresh' ? null : sessionStore.read();
          const resuming = stored !== null && stored.activeRecipeId === recipeId;
          patchState(
            store,
            resuming && stored ? resumeLaunchPatch(stored, cookPortions) : freshLaunchPatch(cookPortions)
          );
        }),
        switchMap(({ recipeId }) =>
          recipesApi.getById(recipeId).pipe(
            tapResponse({
              next: recipe => {
                // Validation is a no-op for fresh sessions and sanitizes restored ones.
                patchState(store, {
                  recipe,
                  isLoading: false,
                  error: null,
                  cookPortions: store.cookPortions() ?? recipe.baseServings,
                  ...validateRestoredSession(recipe),
                });

                const expired = overdueStepIds(store.timers(), Date.now());
                if (expired.length > 0) {
                  // Reload recovery: overdue timers finish silently (pill + toast, never a stale chime).
                  expireTimers(expired, { playChime: false });
                } else {
                  persist();
                }
                ensureTicking();
              },
              error: err => {
                const errorKey = resolveCookingErrorKey(err);
                patchState(store, { recipe: null, isLoading: false, error: errorKey });
                // A missing/deleted recipe clears its stale persisted session.
                if (errorKey === marker('ERRORS.RECIPE_NOT_FOUND')) {
                  const stored = sessionStore.read();
                  if (stored?.activeRecipeId === recipeId) sessionStore.clear();
                }
              },
            })
          )
        )
      )
    );

    return {
      startSession,

      /** Live remaining seconds for a timer: derived from its target while running, frozen otherwise. */
      timerRemainingSeconds(timer: StepTimerState): number {
        return remainingSecondsFor(timer, store.nowMs());
      },

      /** Jump to a step via the progress strip or a Background Timer pill, recording the origin step. */
      goToStep(index: number): void {
        const total = store.recipe()?.steps.length ?? 0;
        if (total === 0 || index < 0 || index >= total) return;

        const current = store.currentStepIndex();
        if (index === current) return;

        const returnIndex = store.returnStepIndex();
        if (returnIndex !== null && index === returnIndex) {
          patchState(store, { currentStepIndex: index, returnStepIndex: null });
          persist();
          return;
        }

        patchState(store, { currentStepIndex: index, returnStepIndex: returnIndex ?? current });
        persist();
      },

      /** Return to the step recorded before a non-sequential jump. */
      returnToStep(): void {
        const returnIndex = store.returnStepIndex();
        if (returnIndex === null) return;
        patchState(store, { currentStepIndex: returnIndex, returnStepIndex: null });
        persist();
      },

      next(): void {
        const total = store.recipe()?.steps.length ?? 0;
        const current = store.currentStepIndex();
        if (total === 0 || current >= total - 1) return;

        // Prototype guard (#37 close-out): a step carrying `timerSeconds` is NOT auto-completed
        // by Next — it completes on timer expiry instead. The prototype simply skips the mark.
        const leaving = store.currentStep();
        const leavingId = leaving?.id ?? null;
        const done = store.completedStepIds();
        const completesOnLeave = leaving !== null && leaving.timerSeconds === undefined;
        patchState(store, {
          currentStepIndex: current + 1,
          returnStepIndex: null,
          completedStepIds:
            leavingId !== null && completesOnLeave && !done.includes(leavingId) ? [...done, leavingId] : done,
        });
        persist();
      },

      previous(): void {
        const current = store.currentStepIndex();
        if (current <= 0) return;
        patchState(store, { currentStepIndex: current - 1, returnStepIndex: null });
        persist();
      },

      openAllSteps(): void {
        patchState(store, { isAllStepsOpen: true });
      },

      closeAllSteps(): void {
        patchState(store, { isAllStepsOpen: false });
      },

      /**
       * Starts a step timer (or resumes a paused one) anchored to `Date.now()` so throttled tabs
       * never drift. Unlocks the Web Audio context synchronously inside the user gesture.
       */
      startTimer(stepId: string): void {
        const step = store.steps().find(candidate => candidate.id === stepId);
        if (!step?.timerSeconds) return;

        const existing = store.timers()[stepId];
        if (existing?.isRunning) return;

        audioCue.unlock();
        const now = Date.now();
        patchState(store, {
          nowMs: now,
          timers: { ...store.timers(), [stepId]: runningTimerState(stepId, step.timerSeconds, existing, now) },
        });
        persist();
        ensureTicking();
      },

      /** Pausing freezes `remainingSeconds` and drops the target timestamp; pausing at zero expires. */
      pauseTimer(stepId: string): void {
        const timer = store.timers()[stepId];
        if (!timer?.isRunning || timer.targetEndTimestampMs === null) return;

        const now = Date.now();
        if (remainingSecondsFor(timer, now) <= 0) {
          expireTimers([stepId], { playChime: true });
          return;
        }

        patchState(store, {
          nowMs: now,
          timers: { ...store.timers(), [stepId]: pausedTimerState(timer, now) },
        });
        persist();
        ensureTicking();
      },

      /**
       * Reset restores the step's initial state: the timer entry (and its Background Timer pill)
       * goes away, and completion is un-marked only when the step was completed solely by timer
       * expiry (`autoCompletedStepIds`).
       */
      resetTimer(stepId: string): void {
        const timer = store.timers()[stepId];
        if (!timer) return;

        const timers = { ...store.timers() };
        delete timers[stepId];

        let completedStepIds = store.completedStepIds();
        let autoCompletedStepIds = store.autoCompletedStepIds();
        if (autoCompletedStepIds.includes(stepId)) {
          completedStepIds = completedStepIds.filter(id => id !== stepId);
          autoCompletedStepIds = autoCompletedStepIds.filter(id => id !== stepId);
        }

        patchState(store, { timers, completedStepIds, autoCompletedStepIds, nowMs: Date.now() });
        persist();
        ensureTicking();
      },

      /** Tapping a finished pill acknowledges it, clearing the terracotta highlight. */
      acknowledgeTimer(stepId: string): void {
        const timer = store.timers()[stepId];
        if (!timer?.isFinished || timer.isAcknowledged) return;
        patchState(store, {
          timers: { ...store.timers(), [stepId]: { ...timer, isAcknowledged: true } },
        });
        persist();
      },

      toggleMute(): void {
        patchState(store, { isMuted: !store.isMuted() });
        persist();
      },

      /** Drops the persisted session and resets state (explicit Close, Finish!, or recipe switch). */
      clearSession(): void {
        stopTicking();
        sessionStore.clear();
        patchState(store, { ...initialCookingSessionState, nowMs: Date.now() });
      },
    };
  }),
  withHooks({
    onInit(store) {
      signalStoreDevtools('CookingSessionStore', store);
    },
  })
);
