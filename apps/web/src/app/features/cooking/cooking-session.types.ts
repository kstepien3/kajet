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
  readonly returnStepIndex: number | null;
  readonly completedStepIds: readonly string[];
  /** Steps completed solely by timer expiry; `Reset` un-marks completion only for these. */
  readonly autoCompletedStepIds: readonly string[];
  readonly timers: Readonly<Record<string, StepTimerState>>;
  readonly isMuted: boolean;
}
