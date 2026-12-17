import { z } from 'zod';

import type { PersistedCookingSession, StepTimerState } from './cooking-session.types';

export const COOKING_SESSION_STORAGE_KEY = 'kajet_cooking_session';

const StepTimerStateSchema = z.object({
  stepId: z.string().trim().min(1),
  totalSeconds: z.number().int().positive(),
  remainingSeconds: z.number().int().min(0),
  targetEndTimestampMs: z.number().nullable(),
  isRunning: z.boolean(),
  isFinished: z.boolean(),
  isAcknowledged: z.boolean(),
});

const PersistedCookingSessionSchema = z.object({
  version: z.literal(1),
  activeRecipeId: z.string().trim().min(1),
  cookPortions: z.number().positive(),
  currentStepIndex: z.number().int().min(0),
  completedStepIds: z.array(z.string().trim().min(1)),
  autoCompletedStepIds: z.array(z.string().trim().min(1)),
  // Defaulted so sessions persisted before dependency acknowledgments existed still parse.
  acknowledgedDependencyStepIds: z.array(z.string().trim().min(1)).default([]),
  timers: z.record(z.string().trim().min(1), StepTimerStateSchema),
  isMuted: z.boolean(),
});

/** Parses the persisted single-session record, rejecting corrupt or inconsistent shapes as `null`. */
export function parseCookingSession(raw: string | null): PersistedCookingSession | null {
  if (!raw) return null;
  let unknown: unknown;
  try {
    unknown = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = PersistedCookingSessionSchema.safeParse(unknown);
  if (!parsed.success) return null;

  for (const [key, timer] of Object.entries(parsed.data.timers)) {
    // Each entry must agree with its record key, and only a running timer carries a target timestamp.
    if (timer.stepId !== key || (timer.targetEndTimestampMs !== null) !== timer.isRunning) return null;
  }
  return parsed.data;
}

export function serializeCookingSession(session: PersistedCookingSession): string {
  return JSON.stringify(session);
}

/** True while any timer is running or finished but not yet acknowledged by the cook. */
export function hasActiveTimerStates(timers: Readonly<Record<string, StepTimerState>>): boolean {
  return Object.values(timers).some(timer => timer.isRunning || (timer.isFinished && !timer.isAcknowledged));
}

/** True while any timer of the persisted session is running or finished but not yet acknowledged. */
export function hasActiveTimers(session: PersistedCookingSession): boolean {
  return hasActiveTimerStates(session.timers);
}
