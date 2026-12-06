import type { RecipeResponse } from '@kajet/shared-contracts';

export function createMockRecipe(overrides: Partial<RecipeResponse> = {}): RecipeResponse {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    ownerUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    householdId: null,
    title: 'Shakshuka with Feta',
    sourceType: 'imported',
    sourceUrl: 'https://www.kwestiasmaku.com/przepis/szakszuka-z-feta',
    sourceAuthor: 'Joanna Nowak',
    sourceAuthorUrl: 'https://www.kwestiasmaku.com/autor/joanna-nowak',
    isPublic: false,
    defaultSlots: ['breakfast'],
    imageUrl: 'https://images.example.com/shakshuka.jpg',
    tags: ['#vegetarian', '#quick'],
    activeTimeMinutes: 8,
    totalTimeMinutes: 18,
    baseServings: 2,
    equipment: ['pan', 'knife_board'],
    note: 'Cook eggs gently over low heat.',
    unitConversions: {
      yieldLabel: '2 portions',
      gramsPerPortion: 340,
      piecesPerPortion: 1,
    },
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
    ],
    steps: [
      {
        id: 'step-1',
        order: 0,
        label: 'Simmer sauce',
        instruction: 'Warm olive oil and simmer tomatoes for 6 minutes.',
        timerSeconds: 360,
        isBackground: true,
        ingredientIds: ['ing-1', 'ing-2'],
      },
      {
        id: 'step-2',
        order: 1,
        label: 'Set eggs',
        instruction: 'Crack eggs into the pan and cover until whites set.',
        isBackground: false,
        dependsOnStepId: 'step-1',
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

export function createMockOriginalRecipe(overrides: Partial<RecipeResponse> = {}): RecipeResponse {
  return createMockRecipe({
    id: '22222222-2222-4222-8222-222222222222',
    title: 'Grandma Apple Pie',
    sourceType: 'original',
    sourceUrl: null,
    sourceAuthor: 'Grandma Halina',
    sourceAuthorUrl: null,
    defaultSlots: ['snack_other'],
    imageUrl: null,
    tags: ['#family', '#dessert'],
    totalTimeMinutes: 60,
    equipment: ['oven', 'baking_sheet', 'bowl'],
    note: 'Use tart apples.',
    cachedPerPortionMacros: { kcal: 290, proteinG: 4, carbsG: 42, fatG: 12 },
    ...overrides,
  });
}
