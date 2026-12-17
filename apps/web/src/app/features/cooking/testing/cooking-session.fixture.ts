import type { PersistedCookingSession, StepTimerState } from '../cooking-session.types';
import { MOCK_COOKING_RECIPE_ID } from './mock-cooking-recipe';

/**
 * Persisted single-session fixture for the shared cooking recipe; `overrides` replace any field.
 * Shared by the cooking unit/component specs and the cooking-mode view harness so one session
 * shape lives in exactly one place.
 */
export function storedSession(overrides: Partial<PersistedCookingSession> = {}): PersistedCookingSession {
  return {
    version: 1,
    activeRecipeId: MOCK_COOKING_RECIPE_ID,
    cookPortions: 2,
    currentStepIndex: 0,
    completedStepIds: [],
    autoCompletedStepIds: [],
    acknowledgedDependencyStepIds: [],
    timers: {},
    isMuted: false,
    ...overrides,
  };
}

/** Running timer fixture anchored at `targetEndTimestampMs`. */
export function runningTimer(stepId: string, targetEndTimestampMs: number): StepTimerState {
  return {
    stepId,
    totalSeconds: 360,
    remainingSeconds: 300,
    targetEndTimestampMs,
    isRunning: true,
    isFinished: false,
    isAcknowledged: false,
  };
}
