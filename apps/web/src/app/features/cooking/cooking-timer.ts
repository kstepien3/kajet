import { marker } from '@jsverse/transloco-keys-manager/marker';

import type { StepTimerState } from './cooking-session.types';

/** The edit floor: a saved duration is never shorter than one second. */
const TIMER_EDIT_FLOOR_SECONDS = 1;

/** The edit cap: 23:59:59, the longest duration the h/m/s editor can express. */
const TIMER_EDIT_CAP_SECONDS = 24 * 3600 - 1;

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
 * The timer state after an inline edit: the edited duration becomes both the remaining and the
 * total, clamped to the 1s floor and the 23:59:59 cap, and the timer lands PAUSED (not finished,
 * not acknowledged, no target) so the cook starts it deliberately. Works from any prior state —
 * a running timer stops, a finished one resurrects (the completion marks stay; `startTimer`
 * un-marks them on the next run), and a step with no entry gets a fresh one.
 */
export function editedTimerState(stepId: string, seconds: number): StepTimerState {
  const clamped = Math.min(Math.max(Math.floor(seconds), TIMER_EDIT_FLOOR_SECONDS), TIMER_EDIT_CAP_SECONDS);
  return {
    stepId,
    totalSeconds: clamped,
    remainingSeconds: clamped,
    targetEndTimestampMs: null,
    isRunning: false,
    isFinished: false,
    isAcknowledged: false,
  };
}

/** Splits a duration into the timer editor's three h/m/s fields, floored to whole seconds. */
export function timerEditFields(totalSeconds: number): readonly [number, number, number] {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return [Math.floor(safe / 3600), Math.floor((safe % 3600) / 60), safe % 60];
}

/**
 * The timer editor's typed h/m/s strings as total seconds: each field keeps its digits only and
 * clamps to its own cap (hours 23, minutes and seconds 59), so the longest entry is 23:59:59.
 */
export function timerEditTotalSeconds(hours: string, minutes: string, seconds: string): number {
  return editFieldSeconds(hours, 23) * 3600 + editFieldSeconds(minutes, 59) * 60 + editFieldSeconds(seconds, 59);
}

function editFieldSeconds(value: string, cap: number): number {
  const parsed = Number.parseInt(value.replace(/\D/g, ''), 10);
  return Number.isFinite(parsed) ? Math.min(parsed, cap) : 0;
}

/**
 * The All-steps timer badge for a step's rounded minutes: raw minutes below one hour
 * (`RECIPES.TIMER_BADGE`), and human-readable hours from one hour up — a 1380-minute step
 * reads "23 h", not "1380 min". Whole hours use the short key; the remainder joins it.
 */
export function sheetTimerBadge(minutes: number): { key: string; params: Record<string, number> } {
  if (minutes < 60) return { key: marker('RECIPES.TIMER_BADGE'), params: { min: minutes } };
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0
    ? { key: marker('COOKING.TIMER_HOURS_SHORT'), params: { hours } }
    : { key: marker('COOKING.TIMER_HOURS_MINUTES_SHORT'), params: { hours, minutes: rest } };
}
