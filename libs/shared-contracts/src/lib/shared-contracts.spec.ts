import { describe, expect, it } from 'vitest';

import {
  CompoundMealComponentSchema,
  CreateImportJobSchema,
  CreateMealPlanEntrySchema,
  CreateRecipeSchema,
  ImportedRecipeDraftSchema,
  MealPlanEntryResponseSchema,
  MealPlanWeekQuerySchema,
  PantryStapleSchema,
  RepeatDaySchema,
  ShoppingListItemSchema,
  UpdateMealPlanEntrySchema,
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

  it('should enforce strict XOR across recipeId, components, and quickMacros', () => {
    const base = { planDate: '2026-12-01', slot: 'breakfast' as const };
    const recipeId = '550e8400-e29b-41d4-a716-446655440000';
    const quickMacros = { kcal: 250, proteinG: 3, carbsG: 30, fatG: 12 };
    const components = [
      {
        id: 'comp-1',
        label: 'Stew',
        eatGrams: 200,
        macrosPer100g: { kcal: 140, proteinG: 14, carbsG: 6, fatG: 6.5 },
      },
    ];

    expect(CreateMealPlanEntrySchema.safeParse({ ...base, recipeId }).success).toBe(true);
    expect(CreateMealPlanEntrySchema.safeParse({ ...base, customLabel: 'Sunday stew', components }).success).toBe(true);
    expect(CreateMealPlanEntrySchema.safeParse({ ...base, customLabel: 'Coffee', quickMacros }).success).toBe(true);

    expect(CreateMealPlanEntrySchema.safeParse({ ...base, recipeId, quickMacros }).success).toBe(false);
    expect(CreateMealPlanEntrySchema.safeParse({ ...base, recipeId, components }).success).toBe(false);
    expect(CreateMealPlanEntrySchema.safeParse({ ...base, components, quickMacros }).success).toBe(false);
    expect(CreateMealPlanEntrySchema.safeParse(base).success).toBe(false);
  });

  it('should accept deleted-recipe history rows carrying only customLabel', () => {
    const parsed = CreateMealPlanEntrySchema.safeParse({
      planDate: '2026-11-30',
      slot: 'snack_other',
      recipeId: null,
      customLabel: "Grandma's cake",
    });
    expect(parsed.success).toBe(true);

    expect(
      CreateMealPlanEntrySchema.safeParse({
        planDate: '2026-11-30',
        slot: 'snack_other',
        customLabel: '',
      }).success
    ).toBe(false);
  });

  it('should default compound component stepGrams to 25 and reject other steps', () => {
    const component = {
      id: 'comp-1',
      label: 'Stew',
      eatGrams: 200,
      macrosPer100g: { kcal: 140, proteinG: 14, carbsG: 6, fatG: 6.5 },
    };

    expect(CompoundMealComponentSchema.parse(component).stepGrams).toBe(25);
    expect(CompoundMealComponentSchema.safeParse({ ...component, stepGrams: 50, aisle: 'dairy' }).success).toBe(true);
    expect(CompoundMealComponentSchema.safeParse({ ...component, stepGrams: 30 }).success).toBe(false);
  });

  it('should keep aisle optional on compound components and reject unknown aisles', () => {
    const component = {
      id: 'comp-1',
      label: 'Stew',
      eatGrams: 200,
      macrosPer100g: { kcal: 140, proteinG: 14, carbsG: 6, fatG: 6.5 },
    };

    const withoutAisle = CompoundMealComponentSchema.parse(component);
    expect(withoutAisle.aisle).toBeUndefined();
    expect(CompoundMealComponentSchema.safeParse({ ...component, aisle: 'produce' }).success).toBe(true);
    expect(CompoundMealComponentSchema.safeParse({ ...component, aisle: 'deli' }).success).toBe(false);
  });

  it('should require strictly positive eatGrams on compound components', () => {
    const component = {
      id: 'comp-1',
      label: 'Stew',
      eatGrams: 200,
      macrosPer100g: { kcal: 140, proteinG: 14, carbsG: 6, fatG: 6.5 },
    };

    expect(CompoundMealComponentSchema.safeParse({ ...component, eatGrams: 0 }).success).toBe(false);
    expect(CompoundMealComponentSchema.safeParse({ ...component, eatGrams: -50 }).success).toBe(false);
    expect(CompoundMealComponentSchema.safeParse({ ...component, eatGrams: Number.NaN }).success).toBe(false);
  });

  it('should require recipeId, productId, or macrosPer100g on compound components', () => {
    expect(CompoundMealComponentSchema.safeParse({ id: 'comp-1', label: 'Ad-hoc soup', eatGrams: 200 }).success).toBe(
      false
    );
    expect(
      CompoundMealComponentSchema.safeParse({
        id: 'comp-2',
        label: "Grandma's goulash",
        recipeId: '550e8400-e29b-41d4-a716-446655440000',
        eatGrams: 200,
      }).success
    ).toBe(true);
    expect(
      CompoundMealComponentSchema.safeParse({
        id: 'comp-3',
        label: 'Milk',
        productId: '550e8400-e29b-41d4-a716-446655440001',
        eatGrams: 200,
      }).success
    ).toBe(true);
  });

  it('should cap customLabel at 180 characters', () => {
    const base = {
      planDate: '2026-12-01',
      slot: 'snack_other' as const,
      quickMacros: { kcal: 250, proteinG: 3, carbsG: 30, fatG: 12 },
    };

    expect(CreateMealPlanEntrySchema.safeParse({ ...base, customLabel: 'x'.repeat(180) }).success).toBe(true);
    expect(CreateMealPlanEntrySchema.safeParse({ ...base, customLabel: 'x'.repeat(181) }).success).toBe(false);
  });

  it('should validate partial updates while keeping the entry-shape XOR', () => {
    expect(UpdateMealPlanEntrySchema.safeParse({ cookPortions: 2 }).success).toBe(true);
    expect(UpdateMealPlanEntrySchema.safeParse({}).success).toBe(true);
    expect(
      UpdateMealPlanEntrySchema.safeParse({
        recipeId: '550e8400-e29b-41d4-a716-446655440000',
        quickMacros: { kcal: 250, proteinG: 3, carbsG: 30, fatG: 12 },
      }).success
    ).toBe(false);
  });

  it('should let a Compound Meal to Recipe swap clear components and customLabel', () => {
    const swap = UpdateMealPlanEntrySchema.safeParse({
      recipeId: '550e8400-e29b-41d4-a716-446655440000',
      components: null,
      customLabel: null,
    });
    expect(swap.success).toBe(true);
    expect(swap.success && swap.data.customLabel).toBeNull();

    expect(UpdateMealPlanEntrySchema.safeParse({ customLabel: null }).success).toBe(true);
    expect(UpdateMealPlanEntrySchema.safeParse({ customLabel: '' }).success).toBe(false);
    expect(
      UpdateMealPlanEntrySchema.safeParse({
        recipeId: '550e8400-e29b-41d4-a716-446655440000',
        components: null,
        quickMacros: { kcal: 250, proteinG: 3, carbsG: 30, fatG: 12 },
      }).success
    ).toBe(false);
  });

  it('should validate meal plan responses with derived entryKind and computed macros', () => {
    const deletedRecipeRow = {
      id: '550e8400-e29b-41d4-a716-446655440005',
      userId: '550e8400-e29b-41d4-a716-446655440006',
      householdId: null,
      planDate: '2026-12-07',
      slot: 'lunch_dinner',
      recipeId: null,
      entryKind: 'recipe',
      cookPortions: 1.5,
      eatPortions: 2,
      eatUnit: 'portion',
      eatingOut: false,
      customLabel: "Grandma's cake",
      quickMacros: null,
      components: null,
      computedMacros: null,
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
    };
    expect(MealPlanEntryResponseSchema.safeParse(deletedRecipeRow).success).toBe(true);

    const quickRow = MealPlanEntryResponseSchema.safeParse({
      ...deletedRecipeRow,
      id: '550e8400-e29b-41d4-a716-446655440007',
      entryKind: 'quick',
      customLabel: 'Coffee',
      quickMacros: { kcal: 5, proteinG: 0.2, carbsG: 0, fatG: 0 },
      computedMacros: { kcal: 5, proteinG: 0.2, carbsG: 0, fatG: 0 },
    });
    expect(quickRow.success).toBe(true);

    expect(MealPlanEntryResponseSchema.safeParse({ ...deletedRecipeRow, entryKind: 'meal' }).success).toBe(false);
  });

  it('should validate the week query and repeat-day payloads', () => {
    expect(MealPlanWeekQuerySchema.safeParse({ weekStart: '2026-12-07' }).success).toBe(true);
    expect(MealPlanWeekQuerySchema.safeParse({ weekStart: '07-12-2026' }).success).toBe(false);
    expect(MealPlanWeekQuerySchema.safeParse({}).success).toBe(false);

    expect(
      RepeatDaySchema.safeParse({ sourceDate: '2026-11-30', targetDate: '2026-12-07', mode: 'replace' }).success
    ).toBe(true);
    expect(
      RepeatDaySchema.safeParse({ sourceDate: '2026-11-30', targetDate: '2026-12-07', mode: 'append' }).success
    ).toBe(true);
    expect(RepeatDaySchema.safeParse({ sourceDate: '2026-11-30', mode: 'merge' }).success).toBe(false);
    expect(RepeatDaySchema.safeParse({ targetDate: '2026-12-07', mode: 'replace' }).success).toBe(false);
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
