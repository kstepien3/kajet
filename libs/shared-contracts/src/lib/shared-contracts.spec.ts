import { describe, expect, it } from 'vitest';

import {
  CreateImportJobSchema,
  CreateMealPlanEntrySchema,
  CreateRecipeSchema,
  ImportedRecipeDraftSchema,
  PantryStapleSchema,
  ShoppingListItemSchema,
} from '../index';

describe('shared-contracts', () => {
  const baseRecipe = {
    title: 'Puff Pastry Pinwheels',
    sourceType: 'original' as const,
    isPublic: false,
    activeTimeMinutes: 15,
    totalTimeMinutes: 35,
    baseServings: 4,
    equipment: ['oven'],
    unitConversions: {
      yieldLabel: '1 tray (8 pcs)',
      piecesPerPortion: 2,
      gramsPerPiece: 45,
      gramsPerPortion: 90,
    },
    perPortionMacrosOverride: {
      kcal: 320,
      proteinG: 8.5,
      carbsG: 34,
      fatG: 16.5,
    },
    ingredients: [
      {
        id: 'ing-1',
        customName: 'Puff pastry',
        quantity: 275,
        unit: 'g' as const,
        aisle: 'frozen' as const,
        macrosPer100: {
          kcal: 360,
          proteinG: 6,
          carbsG: 37,
          fatG: 21,
        },
      },
    ],
    steps: [
      {
        id: 'step-1',
        order: 0,
        stepText: 'Preheat oven to 200C.',
        timerSeconds: 600,
        isBackground: true,
        ingredientIds: [],
      },
      {
        id: 'step-2',
        order: 1,
        stepText: 'Roll pastry and bake.',
        dependsOnStepId: 'step-1',
        ingredientIds: ['ing-1'],
      },
    ],
  };

  it('should accept a valid original recipe with background timer, step dependency, and inline macros', () => {
    const parsed = CreateRecipeSchema.safeParse(baseRecipe);
    expect(parsed.success).toBe(true);
  });

  it('should reject publishing an imported recipe', () => {
    const parsed = CreateRecipeSchema.safeParse({
      ...baseRecipe,
      sourceType: 'imported',
      sourceUrl: 'https://example.com/recipe',
      isPublic: true,
    });
    expect(parsed.success).toBe(false);
  });

  it('should reject a step depending on a later step', () => {
    const parsed = CreateRecipeSchema.safeParse({
      ...baseRecipe,
      steps: [
        {
          id: 'step-1',
          order: 0,
          stepText: 'Wait for oven.',
          dependsOnStepId: 'step-2',
          ingredientIds: [],
        },
        {
          id: 'step-2',
          order: 1,
          stepText: 'Preheat oven.',
          timerSeconds: 600,
          isBackground: true,
          ingredientIds: [],
        },
      ],
    });
    expect(parsed.success).toBe(false);
  });

  it('should enforce 0.5 increments on cookPortions in MealPlanEntry', () => {
    const valid = CreateMealPlanEntrySchema.safeParse({
      planDate: '2026-12-01',
      slot: 'lunch_dinner',
      recipeId: '550e8400-e29b-41d4-a716-446655440000',
      cookPortions: 1.5,
      eatPortions: 2,
      eatUnit: 'piece',
    });
    expect(valid.success).toBe(true);

    const invalid = CreateMealPlanEntrySchema.safeParse({
      planDate: '2026-12-01',
      slot: 'lunch_dinner',
      recipeId: '550e8400-e29b-41d4-a716-446655440000',
      cookPortions: 1.3,
    });
    expect(invalid.success).toBe(false);
  });

  it('should validate imported draft, shopping aggregationKey, and PantryStaple schemas', () => {
    const job = CreateImportJobSchema.parse({
      sourceKind: 'link',
      sourceUrl: 'https://example.com/pie',
    });
    expect(job.targetLanguage).toBe('en');
    expect(job.unitSystem).toBe('metric');

    expect(
      CreateImportJobSchema.safeParse({
        sourceKind: 'link',
        sourceUrl: 'javascript:alert(1)',
      }).success
    ).toBe(false);

    const draft = ImportedRecipeDraftSchema.safeParse({
      ...baseRecipe,
      sourceType: 'imported',
      sourceUrl: 'https://example.com/pie',
      isPublic: false,
    });
    expect(draft.success).toBe(true);

    const shoppingItem = ShoppingListItemSchema.safeParse({
      id: '550e8400-e29b-41d4-a716-446655440001',
      householdId: '550e8400-e29b-41d4-a716-446655440002',
      aggregationKey: 'name:milk|ml',
      name: 'Milk',
      quantity: 400,
      unit: 'ml',
      aisle: 'dairy',
      checked: true,
      isManual: false,
      memberIds: ['550e8400-e29b-41d4-a716-446655440003'],
    });
    expect(shoppingItem.success).toBe(true);

    const staple = PantryStapleSchema.safeParse({
      id: '550e8400-e29b-41d4-a716-446655440004',
      householdId: '550e8400-e29b-41d4-a716-446655440002',
      name: 'Olive oil',
      aisle: 'spices',
      lastBoughtAt: null,
      isLow: false,
    });
    expect(staple.success).toBe(true);
  });
});
