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
    customLabel: "Grandma's cake",
    computedMacros: null,
    ...overrides,
  });
}

/**
 * A compound entry mirroring the prototype's goulash/potatoes/slaw example. Its
 * `computedMacros` match what `calculateCompoundMealMacros` derives from the components.
 */
export function createMockCompoundEntry(overrides: Partial<MealPlanEntryResponse> = {}): MealPlanEntryResponse {
  return createMockMealPlanEntry({
    recipeId: null,
    entryKind: 'compound',
    customLabel: 'Beef goulash with sides',
    components: [
      {
        id: 'comp-goulash',
        label: 'Beef goulash',
        eatGrams: 200,
        stepGrams: 50,
        aisle: 'meat_fish',
        macrosPer100g: { kcal: 170, proteinG: 16, carbsG: 6, fatG: 9 },
      },
      {
        id: 'comp-potatoes',
        label: 'Boiled potatoes',
        eatGrams: 200,
        stepGrams: 50,
        aisle: 'produce',
        macrosPer100g: { kcal: 77, proteinG: 2, carbsG: 17, fatG: 0.1 },
      },
      {
        id: 'comp-slaw',
        label: 'Coleslaw',
        eatGrams: 150,
        stepGrams: 25,
        aisle: 'produce',
        macrosPer100g: { kcal: 43, proteinG: 1, carbsG: 7, fatG: 1.5 },
      },
    ],
    computedMacros: { kcal: 559, proteinG: 37.5, carbsG: 56.5, fatG: 20.5 },
    ...overrides,
  });
}
