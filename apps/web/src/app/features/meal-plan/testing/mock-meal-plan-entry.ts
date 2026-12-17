import type { MealPlanEntryResponse } from '@kajet/shared-contracts';

export function createMockMealPlanEntry(overrides: Partial<MealPlanEntryResponse> = {}): MealPlanEntryResponse {
  return {
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    householdId: null,
    planDate: '2026-12-14',
    slot: 'breakfast',
    recipeId: '11111111-1111-4111-8111-111111111111',
    entryKind: 'recipe',
    cookPortions: 2,
    eatPortions: 1,
    eatUnit: 'portion',
    eatingOut: false,
    customLabel: null,
    quickMacros: null,
    components: null,
    computedMacros: { kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 },
    createdAt: '2026-12-14T06:00:00.000Z',
    updatedAt: '2026-12-14T06:00:00.000Z',
    ...overrides,
  };
}

export function createMockDeletedRecipeEntry(overrides: Partial<MealPlanEntryResponse> = {}): MealPlanEntryResponse {
  return createMockMealPlanEntry({
    recipeId: null,
    customLabel: 'Grandma\'s cake',
    computedMacros: null,
    ...overrides,
  });
}
