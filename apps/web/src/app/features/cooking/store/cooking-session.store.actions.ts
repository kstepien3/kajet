import { editedTimerState, pausedTimerState, remainingSecondsFor, runningTimerState } from '../cooking-timer';
import type { AudioCueService } from '../services/audio-cue.service';
import type {
  CookingSessionMethods,
  CookingSessionMethodSources,
  SessionExpiryHandler,
  TimerEngine,
} from './cooking-session.store.methods';
import { mergeIds, unmarkExpiryCompletion } from './cooking-session.store.state';

/** Step navigation: the progress strip jumps, Next/Previous, and dependency acknowledgement. */
export function createStepNavigation(deps: {
  sources: Pick<
    CookingSessionMethodSources,
    'patch' | 'recipe' | 'currentStepIndex' | 'currentStep' | 'completedStepIds' | 'acknowledgedDependencyStepIds'
  >;
  persist: () => void;
}): Pick<CookingSessionMethods, 'goToStep' | 'next' | 'previous' | 'acknowledgeDependency'> {
  return {
    /** Jump to a step via the progress strip, the dependency banner's quick jump, or a Background Timer pill. */
    goToStep(index: number): void {
      const total = deps.sources.recipe()?.steps.length ?? 0;
      if (total === 0 || index < 0 || index >= total) return;
      if (index === deps.sources.currentStepIndex()) return;

      deps.sources.patch({ currentStepIndex: index });
      deps.persist();
    },

    next(): void {
      const total = deps.sources.recipe()?.steps.length ?? 0;
      const current = deps.sources.currentStepIndex();
      if (total === 0 || current >= total - 1) return;

      // Prototype guard (#37 close-out): a step carrying `timerSeconds` is NOT auto-completed
      // by Next — it completes on timer expiry instead. The prototype simply skips the mark.
      const leaving = deps.sources.currentStep();
      const leavingId = leaving?.id ?? null;
      const done = deps.sources.completedStepIds();
      const completesOnLeave = leaving !== null && leaving.timerSeconds === undefined;
      deps.sources.patch({
        currentStepIndex: current + 1,
        completedStepIds:
          leavingId !== null && completesOnLeave && !done.includes(leavingId) ? [...done, leavingId] : done,
      });
      deps.persist();
    },

    previous(): void {
      const current = deps.sources.currentStepIndex();
      if (current <= 0) return;
      deps.sources.patch({ currentStepIndex: current - 1 });
      deps.persist();
    },

    /** Acknowledges a dependent step's open dependency ("Continue anyway") until a fresh launch or clearSession. */
    acknowledgeDependency(stepId: string): void {
      if (deps.sources.acknowledgedDependencyStepIds().includes(stepId)) return;
      deps.sources.patch({
        acknowledgedDependencyStepIds: mergeIds(deps.sources.acknowledgedDependencyStepIds(), [stepId]),
      });
      deps.persist();
    },
  };
}

/** Starting and pausing step timers, anchored to `Date.now()` so throttled tabs never drift. */
export function createTimerRunActions(deps: {
  sources: Pick<
    CookingSessionMethodSources,
    'patch' | 'steps' | 'timers' | 'completedStepIds' | 'autoCompletedStepIds'
  >;
  audioCue: Pick<AudioCueService, 'unlock'>;
  engine: Pick<TimerEngine, 'ensureTicking'>;
  expire: SessionExpiryHandler;
  persist: () => void;
}): Pick<CookingSessionMethods, 'startTimer' | 'pauseTimer'> {
  return {
    /**
     * Starts a step timer (or resumes a paused one). Unlocks the Web Audio context
     * synchronously inside the user gesture.
     */
    startTimer(stepId: string): void {
      const step = deps.sources.steps().find(candidate => candidate.id === stepId);
      if (!step?.timerSeconds) return;

      const existing = deps.sources.timers()[stepId];
      if (existing?.isRunning) return;

      deps.audioCue.unlock();
      const now = Date.now();
      const totalSeconds = existing?.totalSeconds ?? step.timerSeconds;
      deps.sources.patch({
        nowMs: now,
        ...unmarkExpiryCompletion(stepId, deps.sources.completedStepIds(), deps.sources.autoCompletedStepIds()),
        timers: { ...deps.sources.timers(), [stepId]: runningTimerState(stepId, totalSeconds, existing, now) },
      });
      deps.persist();
      deps.engine.ensureTicking();
    },

    /** Pausing freezes `remainingSeconds` and drops the target timestamp; pausing at zero expires. */
    pauseTimer(stepId: string): void {
      const timer = deps.sources.timers()[stepId];
      if (!timer?.isRunning || timer.targetEndTimestampMs === null) return;

      const now = Date.now();
      if (remainingSecondsFor(timer, now) <= 0) {
        deps.expire([stepId], { playChime: true });
        deps.engine.ensureTicking();
        return;
      }

      deps.sources.patch({
        nowMs: now,
        timers: { ...deps.sources.timers(), [stepId]: pausedTimerState(timer, now) },
      });
      deps.persist();
      deps.engine.ensureTicking();
    },
  };
}

/** Inline timer-duration edits and Reset (timer-entry removal + expiry-completion un-mark). */
export function createTimerEditActions(deps: {
  sources: Pick<
    CookingSessionMethodSources,
    'patch' | 'steps' | 'timers' | 'completedStepIds' | 'autoCompletedStepIds'
  >;
  engine: Pick<TimerEngine, 'ensureTicking'>;
  persist: () => void;
}): Pick<CookingSessionMethods, 'setTimerDuration' | 'resetTimer'> {
  return {
    /** Inline edit of a step's duration — `editedTimerState` owns the clamps and paused landing. */
    setTimerDuration(stepId: string, seconds: number): void {
      if (!deps.sources.steps().some(candidate => candidate.id === stepId)) return;

      deps.sources.patch({
        nowMs: Date.now(),
        timers: { ...deps.sources.timers(), [stepId]: editedTimerState(stepId, seconds) },
      });
      deps.persist();
      deps.engine.ensureTicking();
    },

    /**
     * Reset restores the step's initial state: the timer entry (and its Background Timer pill)
     * goes away, and completion is un-marked only when the step was completed solely by timer
     * expiry (`autoCompletedStepIds`).
     */
    resetTimer(stepId: string): void {
      const timer = deps.sources.timers()[stepId];
      if (!timer) return;

      const timers = { ...deps.sources.timers() };
      delete timers[stepId];

      // Un-mark the expiry completion only for timer-expiry completions (Reset semantics).
      const unmarked = unmarkExpiryCompletion(
        stepId,
        deps.sources.completedStepIds(),
        deps.sources.autoCompletedStepIds()
      );
      deps.sources.patch({ timers, ...unmarked, nowMs: Date.now() });
      deps.persist();
      deps.engine.ensureTicking();
    },
  };
}

/** Background Timer pill cleanup: the finished-pill dismissal (✕) and its tap acknowledgement. */
export function createTimerPillActions(deps: {
  sources: Pick<CookingSessionMethodSources, 'patch' | 'timers'>;
  engine: Pick<TimerEngine, 'ensureTicking'>;
  persist: () => void;
}): Pick<CookingSessionMethods, 'dismissTimer' | 'acknowledgeTimer'> {
  return {
    /** The finished-pill ✕: removes the entry as UI cleanup; completion marks stay untouched. */
    dismissTimer(stepId: string): void {
      const timer = deps.sources.timers()[stepId];
      if (!timer?.isFinished) return;

      const timers = { ...deps.sources.timers() };
      delete timers[stepId];
      deps.sources.patch({ timers, nowMs: Date.now() });
      deps.persist();
      deps.engine.ensureTicking();
    },

    /** Tapping a finished pill acknowledges it, clearing the terracotta highlight. */
    acknowledgeTimer(stepId: string): void {
      const timer = deps.sources.timers()[stepId];
      if (!timer?.isFinished || timer.isAcknowledged) return;
      deps.sources.patch({
        timers: { ...deps.sources.timers(), [stepId]: { ...timer, isAcknowledged: true } },
      });
      deps.persist();
    },
  };
}

/** The session-wide mute toggle; muting fades out a chime that is already sounding. */
export function createMuteToggle(deps: {
  sources: Pick<CookingSessionMethodSources, 'patch' | 'isMuted'>;
  audioCue: Pick<AudioCueService, 'cancelChime'>;
  persist: () => void;
}): Pick<CookingSessionMethods, 'toggleMute'> {
  return {
    toggleMute(): void {
      const isMuted = !deps.sources.isMuted();
      if (isMuted) deps.audioCue.cancelChime();
      deps.sources.patch({ isMuted });
      deps.persist();
    },
  };
}
