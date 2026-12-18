import type { DestroyRef } from '@angular/core';
import type { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { RecipeMicroStep, RecipeResponse } from '@kajet/shared-contracts';
import { tapResponse } from '@ngrx/operators';
import { type RxMethod, rxMethod } from '@ngrx/signals/rxjs-interop';
import type { ZenToastService } from '@ui/toast';
import { type Observable, pipe, switchMap, tap } from 'rxjs';

import type { RecipesApiService } from '@/features/recipes';

import { COOKING_SESSION_STORAGE_KEY } from '../cooking-session.record';
import type { StepDependencyGate, StepTimerState } from '../cooking-session.types';
import { resolveStepDisplayLabel } from '../cooking-step-label';
import { expireInTimers, hasRunningTimers, overdueStepIds, remainingSecondsFor } from '../cooking-timer';
import type { AudioCueService } from '../services/audio-cue.service';
import type { CookingSessionStorageService } from '../services/cooking-session-storage.service';
import {
  createMuteToggle,
  createStepNavigation,
  createTimerEditActions,
  createTimerPillActions,
  createTimerRunActions,
} from './cooking-session.store.actions';
import { createSaveFamilyNote } from './cooking-session.store.notes';
import type { CookingSessionLaunchInput, CookingSessionState } from './cooking-session.store.state';
import {
  dependencyGateFor,
  expiryToastParams,
  initialCookingSessionState,
  loadedSessionPatch,
  mergeIds,
  resolveCookingErrorKey,
  resolveLaunchCommit,
  toPersistedSession,
} from './cooking-session.store.state';

/**
 * Signal-accessor view of the state the method factories read and mutate (the
 * CookingSessionStore itself satisfies it), so every factory takes narrow, typed deps
 * instead of the store.
 */
export interface CookingSessionMethodSources {
  patch: (partial: Partial<CookingSessionState>) => void;
  recipe: () => RecipeResponse | null;
  steps: () => RecipeMicroStep[];
  cookPortions: () => number | null;
  currentStepIndex: () => number;
  currentStep: () => RecipeMicroStep | null;
  completedStepIds: () => readonly string[];
  autoCompletedStepIds: () => readonly string[];
  acknowledgedDependencyStepIds: () => readonly string[];
  timers: () => Readonly<Record<string, StepTimerState>>;
  isMuted: () => boolean;
  isLoading: () => boolean;
  nowMs: () => number;
}

/** The store's full `withMethods` surface, assembled from the factories below. */
export interface CookingSessionMethods {
  startSession: RxMethod<CookingSessionLaunchInput>;
  hydratePersistedSession: () => void;
  timerRemainingSeconds: (timer: StepTimerState) => number;
  goToStep: (index: number) => void;
  next: () => void;
  previous: () => void;
  dependencyGateForStep: (index: number) => StepDependencyGate | null;
  acknowledgeDependency: (stepId: string) => void;
  startTimer: (stepId: string) => void;
  pauseTimer: (stepId: string) => void;
  setTimerDuration: (stepId: string, seconds: number) => void;
  resetTimer: (stepId: string) => void;
  dismissTimer: (stepId: string) => void;
  acknowledgeTimer: (stepId: string) => void;
  toggleMute: () => void;
  saveFamilyNote: (note: string) => Observable<boolean>;
  clearSession: () => void;
}

/** Transitions a batch of expired timers to `finished`, alerts once, and persists. */
export type SessionExpiryHandler = (stepIds: readonly string[], options: { playChime: boolean }) => void;

/** Owns the 1-second interval: runs while any timer runs and fires `onTick` per beat. */
export interface TimerEngine {
  ensureTicking: () => void;
  stopTicking: () => void;
  onTick: () => void;
}

export function createTimerEngine(
  sources: Pick<CookingSessionMethodSources, 'timers' | 'patch'>,
  onExpired: (stepIds: readonly string[]) => void
): TimerEngine {
  let handle: ReturnType<typeof setInterval> | null = null;

  const stopTicking = (): void => {
    if (handle !== null) {
      clearInterval(handle);
      handle = null;
    }
  };
  const ensureTicking = (): void => {
    const running = hasRunningTimers(sources.timers());
    if (running && handle === null) handle = setInterval(engine.onTick, 1000);
    else if (!running && handle !== null) stopTicking();
  };
  const onTick = (): void => {
    sources.patch({ nowMs: Date.now() });
    const expired = overdueStepIds(sources.timers(), Date.now());
    if (expired.length > 0) onExpired(expired);
    ensureTicking();
  };
  const engine: TimerEngine = { ensureTicking, stopTicking, onTick };
  return engine;
}

/**
 * Transitions expired timers to `finished`, auto-completes their steps, and alerts once per
 * expiry batch. `playChime: false` serves reload recovery (pill + toast, never a stale chime).
 */
export function createExpiryHandler(deps: {
  sources: Pick<
    CookingSessionMethodSources,
    'patch' | 'timers' | 'completedStepIds' | 'autoCompletedStepIds' | 'isMuted' | 'steps'
  >;
  audioCue: Pick<AudioCueService, 'playChime'>;
  toast: Pick<ZenToastService, 'show'>;
  transloco: Pick<TranslocoService, 'translate' | 'getActiveLang'>;
  persist: () => void;
}): SessionExpiryHandler {
  return (stepIds, options) => {
    deps.sources.patch({
      timers: expireInTimers(deps.sources.timers(), stepIds),
      completedStepIds: mergeIds(deps.sources.completedStepIds(), stepIds),
      autoCompletedStepIds: mergeIds(deps.sources.autoCompletedStepIds(), stepIds),
    });

    if (options.playChime && !deps.sources.isMuted()) deps.audioCue.playChime();
    // One toast per expiry batch (prototype parity); the chime above also plays once.
    const labels = stepIds.map(stepId =>
      resolveStepDisplayLabel(deps.sources.steps(), stepId, number =>
        deps.transloco.translate('RECIPES.STEP_DEFAULT_LABEL', { number })
      )
    );
    const expiry = expiryToastParams(labels, deps.transloco.getActiveLang());
    deps.toast.show({ message: deps.transloco.translate(expiry.key, expiry.params), variant: 'success' });

    deps.persist();
  };
}

/**
 * Shell-bootstrap plumbing: the persisted-session storage listeners. Hidden tabs throttle the
 * interval (Chrome: up to once per minute), so expiries are re-checked on return; remote clears
 * propagate so a stale tab cannot keep cooking.
 */
export function createSessionListeners(deps: {
  document: Document;
  destroyRef: DestroyRef;
  engine: Pick<TimerEngine, 'stopTicking' | 'onTick'>;
  timers: () => Readonly<Record<string, StepTimerState>>;
  patch: (partial: Partial<CookingSessionState>) => void;
}): void {
  const win = deps.document.defaultView;

  const handleVisibilityChange = (): void => {
    if (deps.document.visibilityState === 'visible' && hasRunningTimers(deps.timers())) deps.engine.onTick();
  };
  deps.document.addEventListener('visibilitychange', handleVisibilityChange);

  const handleStorage = (event: StorageEvent): void => {
    if (event.key === COOKING_SESSION_STORAGE_KEY && event.newValue === null) {
      deps.engine.stopTicking();
      deps.patch({ ...initialCookingSessionState, nowMs: Date.now() });
    }
  };
  win?.addEventListener('storage', handleStorage);

  deps.destroyRef.onDestroy(() => {
    deps.engine.stopTicking();
    deps.document.removeEventListener('visibilitychange', handleVisibilityChange);
    win?.removeEventListener('storage', handleStorage);
  });
}

/** The store's `startSession` action: resume/fresh launch, recipe load, and reload recovery. */
export function createStartSession(deps: {
  sources: CookingSessionMethodSources;
  recipesApi: Pick<RecipesApiService, 'getById'>;
  storage: Pick<CookingSessionStorageService, 'read' | 'clear'>;
  engine: Pick<TimerEngine, 'stopTicking' | 'ensureTicking'>;
  persist: () => void;
  expire: SessionExpiryHandler;
}): RxMethod<CookingSessionLaunchInput> {
  return rxMethod<CookingSessionLaunchInput>(
    pipe(
      tap(({ recipeId, cookPortions, mode }) => {
        deps.engine.stopTicking();
        const commit = resolveLaunchCommit(deps.storage.read(), mode, recipeId, cookPortions);
        if (commit.clearStoredSession) deps.storage.clear();
        deps.sources.patch(commit.patch);
      }),
      switchMap(({ recipeId }) =>
        deps.recipesApi.getById(recipeId).pipe(
          tapResponse({
            next: recipe => {
              deps.sources.patch(loadedSessionPatch(recipe, deps.sources.cookPortions(), deps.sources));

              const expired = overdueStepIds(deps.sources.timers(), Date.now());
              if (expired.length > 0) {
                // Reload recovery: overdue timers finish silently (pill + toast, never a stale chime).
                deps.expire(expired, { playChime: false });
              } else {
                deps.persist();
              }
              deps.engine.ensureTicking();
            },
            error: err => {
              const errorKey = resolveCookingErrorKey(err);
              deps.sources.patch({ recipe: null, isLoading: false, error: errorKey });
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

/** The store's session-lifecycle actions: shell hydration and the explicit Clear/Close reset. */
export function createSessionLifecycle(deps: {
  sources: Pick<CookingSessionMethodSources, 'patch' | 'recipe' | 'isLoading'>;
  storage: Pick<CookingSessionStorageService, 'read' | 'clear'>;
  stopTicking: () => void;
  startSession: (input: CookingSessionLaunchInput) => void;
}): Pick<CookingSessionMethods, 'hydratePersistedSession' | 'clearSession'> {
  let hydrationAttempted = false;
  return {
    /**
     * Shell-bootstrap hydration: restores the persisted session through the resume path as-is
     * when the app shell initializes. One attempt per store lifetime; a remotely cleared session
     * (read() → null) is never resurrected and a non-404 failure keeps storage untouched.
     */
    hydratePersistedSession(): void {
      if (hydrationAttempted || deps.sources.recipe() !== null || deps.sources.isLoading()) return;
      const stored = deps.storage.read();
      if (!stored) return;
      hydrationAttempted = true;
      deps.startSession({ recipeId: stored.activeRecipeId, cookPortions: null, mode: 'resume' });
    },

    /** Drops the persisted session and resets state (explicit Close, Finish!, or recipe switch). */
    clearSession(): void {
      deps.stopTicking();
      deps.storage.clear();
      deps.sources.patch({ ...initialCookingSessionState, nowMs: Date.now() });
    },
  };
}

/** Read-only session queries: live timer seconds and the soft dependency gate. */
export function createSessionQueries(
  sources: Pick<
    CookingSessionMethodSources,
    'nowMs' | 'steps' | 'completedStepIds' | 'acknowledgedDependencyStepIds' | 'timers'
  >
): Pick<CookingSessionMethods, 'timerRemainingSeconds' | 'dependencyGateForStep'> {
  return {
    /** Live remaining seconds for a timer: derived from its target while running, frozen otherwise. */
    timerRemainingSeconds: timer => remainingSecondsFor(timer, sources.nowMs()),

    /** The soft forward-entry gate for the step at `index`; `dependencyGateFor` owns the rules. */
    dependencyGateForStep: index =>
      dependencyGateFor({
        steps: sources.steps(),
        index,
        completedStepIds: sources.completedStepIds(),
        acknowledgedDependencyStepIds: sources.acknowledgedDependencyStepIds(),
        timers: sources.timers(),
        nowMs: sources.nowMs(),
      }),
  };
}

/** Assembles every `withMethods` action of `CookingSessionStore` from narrow, typed dependencies. */
export function createCookingSessionMethods(deps: {
  sources: CookingSessionMethodSources;
  recipesApi: Pick<RecipesApiService, 'getById' | 'update'>;
  storage: Pick<CookingSessionStorageService, 'read' | 'write' | 'clear'>;
  audioCue: Pick<AudioCueService, 'unlock' | 'playChime' | 'cancelChime'>;
  transloco: Pick<TranslocoService, 'translate' | 'getActiveLang'>;
  toast: Pick<ZenToastService, 'show'>;
  document: Document;
  destroyRef: DestroyRef;
}): CookingSessionMethods {
  const { sources, recipesApi, storage, audioCue, transloco, toast, document, destroyRef } = deps;

  const persist = (): void => {
    const recipe = sources.recipe();
    if (recipe) storage.write(toPersistedSession(recipe, sources));
  };

  const expireTimers = createExpiryHandler({ sources, audioCue, toast, transloco, persist });
  const engine = createTimerEngine(sources, stepIds => expireTimers(stepIds, { playChime: true }));
  const startSession = createStartSession({ sources, recipesApi, storage, engine, persist, expire: expireTimers });
  createSessionListeners({ document, destroyRef, engine, timers: sources.timers, patch: sources.patch });

  return {
    startSession,
    ...createSessionLifecycle({ sources, storage, stopTicking: engine.stopTicking, startSession }),
    ...createSessionQueries(sources),
    ...createStepNavigation({ sources, persist }),
    ...createTimerRunActions({ sources, audioCue, engine, expire: expireTimers, persist }),
    ...createTimerEditActions({ sources, engine, persist }),
    ...createTimerPillActions({ sources, engine, persist }),
    ...createMuteToggle({ sources, audioCue, persist }),
    saveFamilyNote: createSaveFamilyNote(partial => sources.patch(partial), sources.recipe, recipesApi),
  };
}
