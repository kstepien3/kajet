import type { RecipeResponse } from '@kajet/shared-contracts';

/** Stable id of the shared cooking fixture, for specs that reference the recipe outside the factory. */
export const MOCK_COOKING_RECIPE_ID = '33333333-3333-4333-8333-333333333333';

/**
 * Cooking Mode fixture: step texts carry `@{ing:ingredientId|quantity}` mentions so
 * specs can exercise step-scoped ingredient scaling. Quantities are base-recipe
 * amounts (baseServings: 2).
 */
export function createMockCookingRecipe(overrides: Partial<RecipeResponse> = {}): RecipeResponse {
  return {
    id: MOCK_COOKING_RECIPE_ID,
    ownerUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    householdId: null,
    title: 'Shakshuka with Feta',
    sourceType: 'original',
    sourceUrl: null,
    sourceAuthor: null,
    sourceAuthorUrl: null,
    isPublic: false,
    defaultSlots: ['breakfast'],
    imageUrl: null,
    tags: ['#vegetarian'],
    activeTimeMinutes: 8,
    totalTimeMinutes: 18,
    baseServings: 2,
    equipment: ['pan'],
    note: null,
    unitConversions: {},
    ingredients: [
      {
        id: 'ing-1',
        customName: 'Chopped tomatoes',
        quantity: 400,
        unit: 'g',
        aisle: 'produce',
        optional: false,
        isStaple: false,
      },
      {
        id: 'ing-2',
        customName: 'Olive oil',
        quantity: 10,
        unit: 'ml',
        aisle: 'dry_goods',
        optional: false,
        isStaple: true,
      },
      {
        id: 'ing-3',
        customName: 'Eggs',
        quantity: 4,
        unit: 'pcs',
        aisle: 'dairy',
        optional: false,
        isStaple: false,
      },
    ],
    steps: [
      {
        id: 'step-1',
        order: 0,
        label: 'Simmer sauce',
        stepText: 'Warm @{ing:ing-2|10} olive oil and simmer @{ing:ing-1|400} chopped tomatoes for 6 minutes.',
        timerSeconds: 360,
        isBackground: true,
        ingredientIds: ['ing-1', 'ing-2'],
      },
      {
        id: 'step-2',
        order: 1,
        label: 'Set eggs',
        stepText: 'Crack @{ing:ing-3|4} eggs into the pan and cover until whites set.',
        isBackground: false,
        dependsOnStepId: 'step-1',
        ingredientIds: ['ing-3'],
      },
      {
        id: 'step-3',
        order: 2,
        stepText: 'Serve hot with crusty bread.',
        isBackground: false,
        ingredientIds: [],
      },
    ],
    perPortionMacrosOverride: null,
    cachedPerPortionMacros: {
      kcal: 390,
      proteinG: 22,
      carbsG: 26,
      fatG: 21,
    },
    createdAt: '2026-12-06T10:00:00.000Z',
    updatedAt: '2026-12-06T10:00:00.000Z',
    ...overrides,
  };
}

/**
 * The shared fixture with every `dependsOnStepId` stripped, for specs exercising step
 * navigation, auto-completion, or rendering without the step-dependency surfaces in the way.
 */
export function createDependencyFreeCookingRecipe(overrides: Partial<RecipeResponse> = {}): RecipeResponse {
  const recipe = createMockCookingRecipe(overrides);
  return {
    ...recipe,
    steps: recipe.steps.map(({ dependsOnStepId: _removed, ...step }) => step),
  };
}
