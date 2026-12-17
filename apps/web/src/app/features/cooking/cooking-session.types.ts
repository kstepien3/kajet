/**
 * A single step timer inside a Cooking Mode session. While running, the countdown is derived
 * from `targetEndTimestampMs - Date.now()` so throttled tabs never drift; `remainingSeconds`
 * is the frozen truth while paused and the initial value before the first start.
 */
export interface StepTimerState {
  readonly stepId: string;
  readonly totalSeconds: number;
  readonly remainingSeconds: number;
  /** Set while running; `null` when paused or finished. */
  readonly targetEndTimestampMs: number | null;
  readonly isRunning: boolean;
  readonly isFinished: boolean;
  /** Finished pills stay terracotta until the cook taps them; `false` only while unacknowledged. */
  readonly isAcknowledged: boolean;
}

/**
 * The single active cooking session persisted in `localStorage` so an accidental refresh or a
 * browser Back never ruins a meal in progress. `returnTo` is deliberately absent: it lives in
 * Angular Router navigation state (`history.state`) and is never persisted.
 */
export interface PersistedCookingSession {
  readonly version: 1;
  readonly activeRecipeId: string;
  readonly cookPortions: number;
  readonly currentStepIndex: number;
  readonly completedStepIds: readonly string[];
  /** Steps completed solely by timer expiry; `Reset` un-marks completion only for these. */
  readonly autoCompletedStepIds: readonly string[];
  /**
   * Dependent steps whose open Step Dependency the cook already acknowledged ("Continue anyway").
   * Acknowledging silences the soft forward-entry confirmation for that step for the rest of the
   * session; a fresh launch or `clearSession` drops it like everything else.
   */
  readonly acknowledgedDependencyStepIds: readonly string[];
  readonly timers: Readonly<Record<string, StepTimerState>>;
  readonly isMuted: boolean;
}

/**
 * Non-blocking info for the current step's incomplete `dependsOnStepId` dependency: what the
 * dependency banner names, plus the live remaining seconds while that step carries a timer entry.
 */
export interface StepDependencyBanner {
  readonly dependencyStepId: string;
  /** 0-based index of the dependency step, for the banner's quick-jump. */
  readonly dependencyStepIndex: number;
  /** 1-based number of the dependency step, for the banner copy. */
  readonly dependencyStepNumber: number;
  /** Live remaining seconds while the dependency timer exists and has not finished; `null` otherwise. */
  readonly remainingSeconds: number | null;
}

/**
 * Forward-entry prompt data: the target step's incomplete `dependsOnStepId` dependency whose timer
 * is ACTIVELY RUNNING and not yet acknowledged — the only state that earns a soft confirmation.
 */
export interface StepDependencyPrompt {
  readonly dependencyStepId: string;
  readonly dependencyStepIndex: number;
  readonly dependencyStepNumber: number;
  readonly remainingSeconds: number;
  readonly targetStepId: string;
  readonly targetStepNumber: number;
}
