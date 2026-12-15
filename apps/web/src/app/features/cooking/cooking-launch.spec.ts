import { resolveCookingLaunchInputs } from './cooking-launch';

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
