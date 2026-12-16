import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { ZenToastService } from '@ui/toast';
import { pipe, switchMap, tap } from 'rxjs';

import { signalStoreDevtools } from '@/core/devtools';
import { RecipesApiService } from '@/features/recipes';

import { COOKING_SESSION_STORAGE_KEY, hasActiveTimerStates } from '../cooking-session.record';
import type { StepTimerState } from '../cooking-session.types';
import { stepLabelOrFallback } from '../cooking-step-label';
import {
  adjustedTimerState,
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
  type CookingSessionLaunchInput,
  dependencyStepNumber,
  effectivePortionCount,
  expiryToastParams,
  initialCookingSessionState,
  loadedSessionPatch,
  mergeIds,
  resolveCookingErrorKey,
  resolveLaunchCommit,
  scaleFactorFor,
  sortedSteps,
  toPersistedSession,
  unmarkExpiryCompletion,
} from './cooking-session.store.state';

export const CookingSessionStore = signalStore(
  { providedIn: 'root' },
  withState(initialCookingSessionState),
  withComputed(({ recipe, cookPortions, currentStepIndex, error, timers, isPreviewingNext }) => {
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
      /** The read-only preview target: the next step, exposed only while a gated `Next` holds the preview open. */
      previewStep: computed(() => (isPreviewingNext() ? (steps()[currentStepIndex() + 1] ?? null) : null)),
      /** 1-based number of the current step's incomplete `dependsOnStepId` dependency, for the preview header. */
      previewWaitStepNumber: computed(() => dependencyStepNumber(steps(), currentStepIndex())),
      // A 404 means the default returnTo (/recipes/:id) points at the missing recipe too.
      isRecipeMissing: computed(() => error() === marker('ERRORS.RECIPE_NOT_FOUND')),
      /** True while any timer runs or sits finished-but-unacknowledged (Close/switch guards). */
      hasActiveTimers: computed(() => hasActiveTimerStates(timers())),
      /** The Active Cooking Banner's visibility signal: a cooking session is loaded and not in an error state. */
      hasActiveSession: computed(() => recipe() !== null && error() === null),
    };
  }),
  withMethods((store, recipesApi = inject(RecipesApiService), storage = inject(CookingSessionStorageService)) => {
    const audioCue = inject(AudioCueService);
    const transloco = inject(TranslocoService);
    const toast = inject(ZenToastService);
    const destroyRef = inject(DestroyRef);
    const document = inject(DOCUMENT);
    const win = document.defaultView;

    let tickHandle: ReturnType<typeof setInterval> | null = null;
    let hydrationAttempted = false;

    const stopTicking = (): void => {
      if (tickHandle !== null) {
        clearInterval(tickHandle);
        tickHandle = null;
      }
    };

    const ensureTicking = (): void => {
      const running = hasRunningTimers(store.timers());
      if (running && tickHandle === null) tickHandle = setInterval(onTick, 1000);
      else if (!running && tickHandle !== null) stopTicking();
    };

    // Hidden tabs throttle the interval (Chrome: up to once per minute), so expiries are
    // re-checked on return; remote clears propagate so a stale tab cannot keep cooking.
    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'visible' && hasRunningTimers(store.timers())) onTick();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleStorage = (event: StorageEvent): void => {
      if (event.key === COOKING_SESSION_STORAGE_KEY && event.newValue === null) {
        stopTicking();
        patchState(store, { ...initialCookingSessionState, nowMs: Date.now() });
      }
    };
    win?.addEventListener('storage', handleStorage);

    destroyRef.onDestroy(() => {
      stopTicking();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      win?.removeEventListener('storage', handleStorage);
    });

    const stepLabelFor = (stepId: string): string =>
      stepLabelOrFallback(store.steps(), stepId, number =>
        transloco.translate('RECIPES.STEP_DEFAULT_LABEL', { number })
      );

    const persist = (): void => {
      const recipe = store.recipe();
      if (!recipe) return;
      storage.write(toPersistedSession(recipe, store));
    };

    /**
     * Transitions expired timers to `finished`, auto-completes their steps, and alerts once per
     * expiry batch. `playChime: false` serves reload recovery (pill + toast, never a stale chime).
     */
    const expireTimers = (stepIds: readonly string[], options: { playChime: boolean }): void => {
      patchState(store, {
        timers: expireInTimers(store.timers(), stepIds),
        completedStepIds: mergeIds(store.completedStepIds(), stepIds),
        autoCompletedStepIds: mergeIds(store.autoCompletedStepIds(), stepIds),
      });

      if (options.playChime && !store.isMuted()) audioCue.playChime();
      // One toast per expiry batch (prototype parity); the chime above also plays once.
      const labels = stepIds.map(stepId => stepLabelFor(stepId));
      const expiry = expiryToastParams(labels, transloco.getActiveLang());
      toast.show({ message: transloco.translate(expiry.key, expiry.params), variant: 'success' });

      persist();
      ensureTicking();
    };

    const onTick = (): void => {
      patchState(store, { nowMs: Date.now() });
      const expired = overdueStepIds(store.timers(), Date.now());
      if (expired.length > 0) expireTimers(expired, { playChime: true });
      ensureTicking();
    };

    const startSession = rxMethod<CookingSessionLaunchInput>(
      pipe(
        tap(({ recipeId, cookPortions, mode }) => {
          stopTicking();
          const commit = resolveLaunchCommit(storage.read(), mode, recipeId, cookPortions);
          if (commit.clearStoredSession) storage.clear();
          patchState(store, commit.patch);
        }),
        switchMap(({ recipeId }) =>
          recipesApi.getById(recipeId).pipe(
            tapResponse({
              next: recipe => {
                patchState(store, loadedSessionPatch(recipe, store.cookPortions(), store));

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
                  const stored = storage.read();
                  if (stored?.activeRecipeId === recipeId) storage.clear();
                }
              },
            })
          )
        )
      )
    );

    return {
      startSession,

      /**
       * Shell-bootstrap hydration: restores the persisted session through the resume path as-is
       * when the app shell initializes. One attempt per store lifetime; a remotely cleared session
       * (read() → null) is never resurrected and a non-404 failure keeps storage untouched.
       */
      hydratePersistedSession(): void {
        if (hydrationAttempted || store.recipe() !== null || store.isLoading()) return;
        const stored = storage.read();
        if (!stored) return;
        hydrationAttempted = true;
        startSession({ recipeId: stored.activeRecipeId, cookPortions: null, mode: 'resume' });
      },

      /** Live remaining seconds for a timer: derived from its target while running, frozen otherwise. */
      timerRemainingSeconds(timer: StepTimerState): number {
        return remainingSecondsFor(timer, store.nowMs());
      },

      /** Jump to a step via the progress strip or a Background Timer pill. */
      goToStep(index: number): void {
        const total = store.recipe()?.steps.length ?? 0;
        if (total === 0 || index < 0 || index >= total) return;
        if (index === store.currentStepIndex()) {
          patchState(store, { isPreviewingNext: false });
          return;
        }

        patchState(store, { currentStepIndex: index, isPreviewingNext: false });
        persist();
      },

      next(): void {
        const total = store.recipe()?.steps.length ?? 0;
        const current = store.currentStepIndex();
        if (total === 0 || current >= total - 1) return;
        // While a dependency preview is open, Next never advances further (ArrowRight is a no-op).
        if (store.isPreviewingNext()) return;

        // Preview-gated Step Dependency (#39): an incomplete `dependsOnStepId` dependency holds
        // Next on a read-only preview of the next step; completion comes only from auto-complete-
        // on-Next (3A) and timer expiry (3B) — there is no manual override.
        const leaving = store.currentStep();
        const dependencyId = leaving?.dependsOnStepId;
        if (dependencyId && !store.completedStepIds().includes(dependencyId)) {
          patchState(store, { isPreviewingNext: true });
          return;
        }

        // Prototype guard (#37 close-out): a step carrying `timerSeconds` is NOT auto-completed
        // by Next — it completes on timer expiry instead. The prototype simply skips the mark.
        const leavingId = leaving?.id ?? null;
        const done = store.completedStepIds();
        const completesOnLeave = leaving !== null && leaving.timerSeconds === undefined;
        patchState(store, {
          currentStepIndex: current + 1,
          isPreviewingNext: false,
          completedStepIds:
            leavingId !== null && completesOnLeave && !done.includes(leavingId) ? [...done, leavingId] : done,
        });
        persist();
      },

      /** Closes the dependency preview, restoring the normal Previous / Next row on the active step. */
      closePreview(): void {
        if (!store.isPreviewingNext()) return;
        patchState(store, { isPreviewingNext: false });
      },

      previous(): void {
        const current = store.currentStepIndex();
        if (current <= 0) return;
        patchState(store, { currentStepIndex: current - 1, isPreviewingNext: false });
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
        // A restart of an expired timer is a fresh round: un-mark its expiry completion (as Reset does).
        const unmarked = unmarkExpiryCompletion(stepId, store.completedStepIds(), store.autoCompletedStepIds());
        patchState(store, {
          nowMs: now,
          ...unmarked,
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

      /** ±1 min style adjustment of a running or paused timer; `adjustedTimerState` owns the clamps. */
      adjustTimer(stepId: string, deltaSeconds: number): void {
        const timer = store.timers()[stepId];
        if (!timer) return;

        const now = Date.now();
        const stepTimerSeconds = store.steps().find(step => step.id === stepId)?.timerSeconds ?? 0;
        const adjusted = adjustedTimerState(timer, deltaSeconds, stepTimerSeconds, now);
        if (!adjusted) return;

        patchState(store, { nowMs: now, timers: { ...store.timers(), [stepId]: adjusted } });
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

        // Un-mark the expiry completion only for timer-expiry completions (Reset semantics).
        const unmarked = unmarkExpiryCompletion(stepId, store.completedStepIds(), store.autoCompletedStepIds());
        patchState(store, { timers, ...unmarked, nowMs: Date.now() });
        persist();
        ensureTicking();
      },

      /** The finished-pill ✕: removes the entry as UI cleanup; completion marks stay untouched. */
      dismissTimer(stepId: string): void {
        const timer = store.timers()[stepId];
        if (!timer?.isFinished) return;

        const timers = { ...store.timers() };
        delete timers[stepId];
        patchState(store, { timers, nowMs: Date.now() });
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
        const isMuted = !store.isMuted();
        if (isMuted) audioCue.cancelChime(); // Muting fades out a chime that is already sounding.
        patchState(store, { isMuted });
        persist();
      },

      /** Drops the persisted session and resets state (explicit Close, Finish!, or recipe switch). */
      clearSession(): void {
        stopTicking();
        storage.clear();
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
