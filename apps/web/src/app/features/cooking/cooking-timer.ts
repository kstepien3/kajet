import type { StepTimerState } from './cooking-session.types';

/** The ±1 min adjustment quantum: one minute in seconds. */
export const TIMER_ADJUSTMENT_QUANTUM_SECONDS = 60;

/** The base upper cap for positive adjustments; a longer step raises it to its own duration. */
export const TIMER_ADJUSTMENT_CAP_SECONDS = 4 * 3600;

/**
 * Formats a countdown: zero-padded `HH:MM:SS` for totals of one hour or more (`01:00:00`),
 * `MM:SS` below that with minutes counting past 59 as today (`59:59`).
 */
export function formatTimerCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Live countdown in whole seconds: derived from `targetEndTimestampMs - nowMs` (rounded up so
 * `00:01` covers the final second) while running, and the frozen value while paused or finished.
 */
export function remainingSecondsFor(timer: StepTimerState, nowMs: number): number {
  if (timer.isRunning && timer.targetEndTimestampMs !== null) {
    return Math.max(0, Math.ceil((timer.targetEndTimestampMs - nowMs) / 1000));
  }
  return timer.remainingSeconds;
}

export function hasRunningTimers(timers: Readonly<Record<string, StepTimerState>>): boolean {
  return Object.values(timers).some(timer => timer.isRunning);
}

/** Step ids whose running timer target has passed; drives both the tick and reload recovery. */
export function overdueStepIds(timers: Readonly<Record<string, StepTimerState>>, nowMs: number): string[] {
  return Object.values(timers)
    .filter(timer => timer.isRunning && timer.targetEndTimestampMs !== null && timer.targetEndTimestampMs <= nowMs)
    .map(timer => timer.stepId);
}

/** Transitions the given timers to `finished` (remaining 00:00, no target) in a new record. */
export function expireInTimers(
  timers: Readonly<Record<string, StepTimerState>>,
  stepIds: readonly string[]
): Record<string, StepTimerState> {
  const nextTimers = { ...timers };
  for (const stepId of stepIds) {
    const timer = nextTimers[stepId];
    if (!timer) continue;
    nextTimers[stepId] = {
      ...timer,
      isRunning: false,
      isFinished: true,
      remainingSeconds: 0,
      targetEndTimestampMs: null,
    };
  }
  return nextTimers;
}

/**
 * Builds the running timer for a start: a fresh round from `totalSeconds`, or a paused timer
 * resumed from its frozen `remainingSeconds`. Anchored to `nowMs` so throttled tabs never drift.
 */
export function runningTimerState(
  stepId: string,
  totalSeconds: number,
  existing: StepTimerState | undefined,
  nowMs: number
): StepTimerState {
  const resumesPaused =
    existing !== undefined &&
    !existing.isFinished &&
    existing.targetEndTimestampMs === null &&
    existing.remainingSeconds > 0;
  const remainingSeconds = resumesPaused ? existing.remainingSeconds : totalSeconds;
  return {
    stepId,
    totalSeconds,
    remainingSeconds,
    targetEndTimestampMs: nowMs + remainingSeconds * 1000,
    isRunning: true,
    isFinished: false,
    isAcknowledged: false,
  };
}

/** Freezes a running timer at its current remaining seconds and drops the target timestamp. */
export function pausedTimerState(timer: StepTimerState, nowMs: number): StepTimerState {
  return {
    ...timer,
    isRunning: false,
    remainingSeconds: remainingSecondsFor(timer, nowMs),
    targetEndTimestampMs: null,
  };
}

/**
 * Applies a `deltaSeconds` shift to a running or paused timer (the ±1 min controls): running
 * timers re-anchor their target from the derived remaining, paused ones shift the frozen value.
 * Defensive clamps (the UI also disables the buttons): remaining never exceeds the
 * `max(4h, step.timerSeconds)` cap, a negative shift is rejected outright while remaining ≤ 60s,
 * and a shift landing at ≤ 0 is rejected. `null` rejects the adjustment or a finished timer.
 */
export function adjustedTimerState(
  timer: StepTimerState,
  deltaSeconds: number,
  stepTimerSeconds: number,
  nowMs: number
): StepTimerState | null {
  if (timer.isFinished) return null;

  const current = remainingSecondsFor(timer, nowMs);
  if (deltaSeconds < 0 && current <= TIMER_ADJUSTMENT_QUANTUM_SECONDS) return null;

  const adjusted = current + deltaSeconds;
  if (adjusted <= 0) return null;

  const clamped = Math.min(adjusted, Math.max(TIMER_ADJUSTMENT_CAP_SECONDS, stepTimerSeconds));
  return {
    ...timer,
    remainingSeconds: clamped,
    targetEndTimestampMs: timer.isRunning ? nowMs + clamped * 1000 : null,
  };
}

/**
 * The timer card's ±1 min button gating, mirroring `adjustedTimerState`'s clamps off the
 * live remaining: `-1` stays disabled at ≤ 60s (it may never push the timer to zero) and
 * `+1` at the `max(4h, step.timerSeconds)` cap.
 */
export function timerAdjustmentAvailability(
  remainingSeconds: number,
  stepTimerSeconds: number
): { readonly canSubtract: boolean; readonly canAdd: boolean } {
  return {
    canSubtract: remainingSeconds > TIMER_ADJUSTMENT_QUANTUM_SECONDS,
    canAdd:
      remainingSeconds + TIMER_ADJUSTMENT_QUANTUM_SECONDS <= Math.max(TIMER_ADJUSTMENT_CAP_SECONDS, stepTimerSeconds),
  };
}
