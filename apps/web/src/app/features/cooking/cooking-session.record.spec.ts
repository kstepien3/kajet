import {
  COOKING_SESSION_STORAGE_KEY,
  hasActiveTimers,
  parseCookingSession,
  serializeCookingSession,
} from './cooking-session.record';
import type { PersistedCookingSession, StepTimerState } from './cooking-session.types';
import { storedSession } from './testing/cooking-session.fixture';

function runningTimer(stepId: string, targetEndTimestampMs: number): StepTimerState {
  return {
    stepId,
    totalSeconds: 360,
    remainingSeconds: 360,
    targetEndTimestampMs,
    isRunning: true,
    isFinished: false,
    isAcknowledged: false,
  };
}

/** Record-spec baseline: a mid-progress session with one completed step. */
function session(overrides: Partial<PersistedCookingSession> = {}): PersistedCookingSession {
  return storedSession({ currentStepIndex: 1, completedStepIds: ['step-1'], ...overrides });
}

describe('cooking-session.record', () => {
  it('should round-trip a session through serialize and parse', () => {
    const original = session({
      timers: { 'step-1': runningTimer('step-1', 1_800_000) },
      autoCompletedStepIds: ['step-1'],
      acknowledgedDependencyStepIds: ['step-2'],
      isMuted: true,
    });

    expect(parseCookingSession(serializeCookingSession(original))).toEqual(original);
  });

  it('should default acknowledgedDependencyStepIds for records persisted before it existed', () => {
    // JSON.stringify drops the undefined key, reproducing a legacy persisted record.
    const legacy = JSON.stringify({ ...session(), acknowledgedDependencyStepIds: undefined });

    expect(parseCookingSession(legacy)?.acknowledgedDependencyStepIds).toEqual([]);
  });

  it('should never persist returnTo (it lives in Router navigation state only)', () => {
    const serialized = serializeCookingSession(session());
    expect(serialized).not.toContain('returnTo');
    expect(Object.keys(JSON.parse(serialized) as Record<string, unknown>)).not.toContain('returnTo');
  });

  it('should use the kajet_cooking_session storage key', () => {
    expect(COOKING_SESSION_STORAGE_KEY).toBe('kajet_cooking_session');
  });

  it('should return null for missing, corrupt, or outdated records', () => {
    expect(parseCookingSession(null)).toBeNull();
    expect(parseCookingSession('')).toBeNull();
    expect(parseCookingSession('not json')).toBeNull();
    expect(parseCookingSession(JSON.stringify({ ...session(), version: 2 }))).toBeNull();
    expect(parseCookingSession(JSON.stringify({ ...session(), activeRecipeId: '' }))).toBeNull();
    expect(parseCookingSession(JSON.stringify({ ...session(), cookPortions: -1 }))).toBeNull();
    expect(parseCookingSession(JSON.stringify({ ...session(), currentStepIndex: -1 }))).toBeNull();
    expect(parseCookingSession(JSON.stringify({ ...session(), completedStepIds: 'step-1' }))).toBeNull();
  });

  it('should reject timer records with mismatched or inconsistent state', () => {
    const mismatchedKey = session({ timers: { 'step-1': runningTimer('other-step', 1_800_000) } });
    expect(parseCookingSession(serializeCookingSession(mismatchedKey))).toBeNull();

    const runningWithoutTarget = session({
      timers: { 'step-1': { ...runningTimer('step-1', 1), targetEndTimestampMs: null } },
    });
    expect(parseCookingSession(serializeCookingSession(runningWithoutTarget))).toBeNull();

    const pausedWithTarget = session({
      timers: { 'step-1': { ...runningTimer('step-1', 1), isRunning: false } },
    });
    expect(parseCookingSession(serializeCookingSession(pausedWithTarget))).toBeNull();

    const negativeRemaining = session({
      timers: { 'step-1': { ...runningTimer('step-1', 1), remainingSeconds: -5, isRunning: false } },
    });
    expect(parseCookingSession(serializeCookingSession(negativeRemaining))).toBeNull();
  });

  it('should report active timers as running or finished-unacknowledged only', () => {
    expect(hasActiveTimers(session())).toBe(false);
    expect(hasActiveTimers(session({ timers: { 'step-1': runningTimer('step-1', 1) } }))).toBe(true);

    const paused: StepTimerState = {
      stepId: 'step-1',
      totalSeconds: 360,
      remainingSeconds: 120,
      targetEndTimestampMs: null,
      isRunning: false,
      isFinished: false,
      isAcknowledged: false,
    };
    expect(hasActiveTimers(session({ timers: { 'step-1': paused } }))).toBe(false);

    const finishedUnacknowledged: StepTimerState = { ...paused, isFinished: true, remainingSeconds: 0 };
    expect(hasActiveTimers(session({ timers: { 'step-1': finishedUnacknowledged } }))).toBe(true);

    const finishedAcknowledged: StepTimerState = { ...finishedUnacknowledged, isAcknowledged: true };
    expect(hasActiveTimers(session({ timers: { 'step-1': finishedAcknowledged } }))).toBe(false);
  });
});
