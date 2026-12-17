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

/** The verdict of `clampTimerAdjustment` for one candidate shift. */
export interface TimerAdjustmentClamp {
  /** True when the shift is allowed: a negative shift needs remaining > 60s and the result stays above zero. */
  readonly accepted: boolean;
  /** True when the shifted value fits the `max(4h, step.timerSeconds)` cap without being clamped. */
  readonly withinCap: boolean;
  /** The remaining seconds after the shift, clamped to the cap; meaningful only when `accepted`. */
  readonly seconds: number;
}

/**
 * The ONE clamp source for the ±1 min adjustment: the 60s floor and the
 * `max(4h, step.timerSeconds)` cap live here, and both `adjustedTimerState` (the mutation) and
 * `timerAdjustmentAvailability` (the button gating) derive from it, so they can never drift.
 */
export function clampTimerAdjustment(
  remainingSeconds: number,
  deltaSeconds: number,
  stepTimerSeconds: number
): TimerAdjustmentClamp {
  const cap = Math.max(TIMER_ADJUSTMENT_CAP_SECONDS, stepTimerSeconds);
  const adjusted = remainingSeconds + deltaSeconds;
  const floorRejected = deltaSeconds < 0 && remainingSeconds <= TIMER_ADJUSTMENT_QUANTUM_SECONDS;
  return {
    accepted: !floorRejected && adjusted > 0,
    withinCap: adjusted <= cap,
    seconds: Math.min(adjusted, cap),
  };
}

/**
 * Applies a `deltaSeconds` shift to a running or paused timer (the ±1 min controls): running
 * timers re-anchor their target from the derived remaining, paused ones shift the frozen value.
 * The clamps live in `clampTimerAdjustment` (the UI also disables the buttons off it): a shift
 * hitting the 60s floor or landing at ≤ 0 is rejected, one past the cap is clamped, and a
 * finished timer is always rejected. `null` rejects the adjustment.
 */
export function adjustedTimerState(
  timer: StepTimerState,
  deltaSeconds: number,
  stepTimerSeconds: number,
  nowMs: number
): StepTimerState | null {
  if (timer.isFinished) return null;

  const clamp = clampTimerAdjustment(remainingSecondsFor(timer, nowMs), deltaSeconds, stepTimerSeconds);
  if (!clamp.accepted) return null;

  return {
    ...timer,
    remainingSeconds: clamp.seconds,
    targetEndTimestampMs: timer.isRunning ? nowMs + clamp.seconds * 1000 : null,
  };
}

/**
 * The timer card's ±1 min button gating, derived from the same clamp source as
 * `adjustedTimerState`: `-1` stays disabled while the floor rejects the shift (remaining ≤ 60s,
 * it may never push the timer to zero) and `+1` once the shift would hit the
 * `max(4h, step.timerSeconds)` cap.
 */
export function timerAdjustmentAvailability(
  remainingSeconds: number,
  stepTimerSeconds: number
): { readonly canSubtract: boolean; readonly canAdd: boolean } {
  const subtract = clampTimerAdjustment(remainingSeconds, -TIMER_ADJUSTMENT_QUANTUM_SECONDS, stepTimerSeconds);
  const add = clampTimerAdjustment(remainingSeconds, TIMER_ADJUSTMENT_QUANTUM_SECONDS, stepTimerSeconds);
  return {
    canSubtract: subtract.accepted,
    canAdd: add.accepted && add.withinCap,
  };
}
