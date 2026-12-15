import { resolveCookingLaunchInputs, resolveSessionLaunchAction } from './cooking-launch';
import type { PersistedCookingSession } from './cooking-session.types';

function storedSession(overrides: Partial<PersistedCookingSession> = {}): PersistedCookingSession {
  return {
    version: 1,
    activeRecipeId: '33333333-3333-4333-8333-333333333333',
    cookPortions: 2,
    currentStepIndex: 0,
    returnStepIndex: null,
    completedStepIds: [],
    autoCompletedStepIds: [],
    timers: {},
    isMuted: false,
    ...overrides,
  };
}

const RECIPE_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_RECIPE_ID = '44444444-4444-4444-8444-444444444444';

const RUNNING_TIMER = {
  stepId: 'step-1',
  totalSeconds: 360,
  remainingSeconds: 300,
  targetEndTimestampMs: 1_800_000,
  isRunning: true,
  isFinished: false,
  isAcknowledged: false,
};

describe('resolveSessionLaunchAction', () => {
  it('should start fresh when no session is stored', () => {
    expect(resolveSessionLaunchAction(null, RECIPE_ID, 2)).toBe('fresh');
    expect(resolveSessionLaunchAction(null, RECIPE_ID, null)).toBe('fresh');
  });

  it('should resume the stored session for the same recipe on reload or direct visits', () => {
    const stored = storedSession();
    expect(resolveSessionLaunchAction(stored, RECIPE_ID, 2)).toBe('resume');
    expect(resolveSessionLaunchAction(stored, RECIPE_ID, null)).toBe('resume');
  });

  it('should prompt before replacing another recipe session with active timers, and stay silent when idle', () => {
    const active = storedSession({ timers: { 'step-1': RUNNING_TIMER } });
    expect(resolveSessionLaunchAction(active, OTHER_RECIPE_ID, 2)).toBe('confirm-replace');

    const idle = storedSession();
    expect(resolveSessionLaunchAction(idle, OTHER_RECIPE_ID, 2)).toBe('fresh');
  });

  it('should prompt before restarting the same recipe with different portions while timers are active', () => {
    const active = storedSession({ timers: { 'step-1': RUNNING_TIMER } });
    expect(resolveSessionLaunchAction(active, RECIPE_ID, 3)).toBe('confirm-restart');
    expect(resolveSessionLaunchAction(active, RECIPE_ID, 2)).toBe('resume');
    expect(resolveSessionLaunchAction(active, RECIPE_ID, null)).toBe('resume');
  });

  it('should update portions in place when the stored session is idle', () => {
    const idle = storedSession();
    expect(resolveSessionLaunchAction(idle, RECIPE_ID, 3)).toBe('resume');
  });
});

describe('resolveCookingLaunchInputs', () => {
  const recipeId = '11111111-1111-4111-8111-111111111111';
  const defaultReturnTo = `/recipes/${recipeId}`;

  it('should default cookPortions to null and returnTo to the recipe Kartka on a direct visit', () => {
    expect(resolveCookingLaunchInputs(null, recipeId)).toEqual({ cookPortions: null, returnTo: defaultReturnTo });
    expect(resolveCookingLaunchInputs(undefined, recipeId)).toEqual({ cookPortions: null, returnTo: defaultReturnTo });
  });

  it('should read cookPortions and a safe returnTo from navigation state', () => {
    const inputs = resolveCookingLaunchInputs({ cookPortions: 3, returnTo: '/meal-plan' }, recipeId);
    expect(inputs).toEqual({ cookPortions: 3, returnTo: '/meal-plan' });
  });

  it('should reject an unsafe returnTo and fall back to the recipe Kartka', () => {
    expect(resolveCookingLaunchInputs({ returnTo: '//evil.example.com' }, recipeId).returnTo).toBe(defaultReturnTo);
    expect(resolveCookingLaunchInputs({ returnTo: '/login' }, recipeId).returnTo).toBe(defaultReturnTo);
    expect(resolveCookingLaunchInputs({ returnTo: 'recipes' }, recipeId).returnTo).toBe(defaultReturnTo);
    expect(resolveCookingLaunchInputs({ returnTo: 42 }, recipeId).returnTo).toBe(defaultReturnTo);
  });

  it('should reject non-positive or non-numeric cookPortions', () => {
    expect(resolveCookingLaunchInputs({ cookPortions: 0 }, recipeId).cookPortions).toBeNull();
    expect(resolveCookingLaunchInputs({ cookPortions: -2 }, recipeId).cookPortions).toBeNull();
    expect(resolveCookingLaunchInputs({ cookPortions: '3' }, recipeId).cookPortions).toBeNull();
    expect(resolveCookingLaunchInputs({ cookPortions: Number.NaN }, recipeId).cookPortions).toBeNull();
  });
});
