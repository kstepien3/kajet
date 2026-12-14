import {
  CreateRecipeSchema,
  EquipmentTypeSchema,
  RecipeListQuerySchema,
  RecipePdfQuerySchema,
  RecipeResponseSchema,
  UpdateRecipeSchema,
} from '../index';
import { makeCreateRecipePayload } from './testing/recipe-fixtures';

describe('recipe contracts', () => {
  function setup() {
    const validRecipe = makeCreateRecipePayload({
      title: 'Shakshuka with Feta',
      sourceType: 'imported',
      sourceUrl: 'https://example.com/shakshuka',
      sourceAuthor: 'Joanna Nowak',
      sourceAuthorUrl: 'https://example.com/joanna',
      isPublic: false,
      defaultSlots: ['breakfast', 'lunch_dinner'],
      imageUrl: 'https://example.com/shakshuka.jpg',
      tags: ['#vegetarian', '#quick'],
      activeTimeMinutes: 8,
      totalTimeMinutes: 18,
      baseServings: 2,
      equipment: ['pan', 'knife_board'],
      note: 'Keep heat low after cracking eggs.',
      unitConversions: {
        yieldLabel: '1 skillet (2 portions)',
        gramsPerPortion: 340,
      },
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Canned tomatoes',
          quantity: 400,
          unit: 'g',
          aisle: 'dry_goods',
          isStaple: false,
        },
        {
          id: 'ing-2',
          customName: 'Olive oil',
          quantity: 10,
          unit: 'ml',
          aisle: 'spices',
          isStaple: true,
        },
      ],
      steps: [
        {
          id: 'step-1',
          order: 0,
          label: 'Simmer sauce',
          stepText: 'Simmer olive oil and tomatoes for 6 minutes.',
          timerSeconds: 360,
          isBackground: true,
          ingredientIds: ['ing-1', 'ing-2'],
        },
        {
          id: 'step-2',
          order: 1,
          label: 'Poach eggs',
          stepText: 'Crack eggs on top and cover.',
          dependsOnStepId: 'step-1',
          ingredientIds: [],
        },
      ],
    });

    return { validRecipe };
  }

  it('should accept EquipmentType and extended CreateRecipeSchema fields', () => {
    const { validRecipe } = setup();

    expect(EquipmentTypeSchema.options).toEqual([
      'pan',
      'pot',
      'oven',
      'blender',
      'baking_sheet',
      'air_fryer',
      'food_processor',
      'knife_board',
      'bowl',
    ]);

    const parsed = CreateRecipeSchema.parse(validRecipe);

    expect(parsed.defaultSlots).toEqual(['breakfast', 'lunch_dinner']);
    expect(parsed.equipment).toEqual(['pan', 'knife_board']);
    expect(parsed.tags).toEqual(['#vegetarian', '#quick']);
    expect(parsed.sourceAuthorUrl).toBe('https://example.com/joanna');
    expect(parsed.ingredients[1]?.isStaple).toBe(true);
    expect(parsed.steps[0]?.label).toBe('Simmer sauce');
  });

  it('should reject invalid equipment values and totalTimeMinutes below activeTimeMinutes', () => {
    const { validRecipe } = setup();

    expect(
      CreateRecipeSchema.safeParse({
        ...validRecipe,
        equipment: ['microwave'],
      }).success
    ).toBe(false);

    expect(
      CreateRecipeSchema.safeParse({
        ...validRecipe,
        activeTimeMinutes: 25,
        totalTimeMinutes: 15,
      }).success
    ).toBe(false);

    expect(
      CreateRecipeSchema.safeParse({
        ...validRecipe,
        steps: [
          {
            id: 'step-1',
            order: 0,
            stepText: 'Use missing ingredient.',
            ingredientIds: ['unknown-ing'],
          },
        ],
      }).success
    ).toBe(false);
  });

  it('should validate UpdateRecipeSchema partial payloads and reject imported + isPublic true', () => {
    const { validRecipe } = setup();

    const partial = UpdateRecipeSchema.parse({
      title: 'Updated Shakshuka',
      defaultSlots: [],
      tags: ['#brunch'],
    });
    expect(partial).toEqual({
      title: 'Updated Shakshuka',
      defaultSlots: [],
      tags: ['#brunch'],
    });
    expect('isPublic' in partial).toBe(false);
    expect('equipment' in partial).toBe(false);

    const illegalPublicImport = UpdateRecipeSchema.safeParse({
      sourceType: 'imported',
      isPublic: true,
    });
    expect(illegalPublicImport.success).toBe(false);

    const invalidTimeRange = UpdateRecipeSchema.safeParse({
      activeTimeMinutes: 30,
      totalTimeMinutes: 20,
    });
    expect(invalidTimeRange.success).toBe(false);

    const mismatchedStepsAndIngredients = UpdateRecipeSchema.safeParse({
      ingredients: validRecipe.ingredients,
      steps: [
        {
          id: 'step-1',
          order: 0,
          stepText: 'Use unknown ingredient.',
          ingredientIds: ['missing'],
        },
      ],
    });
    expect(mismatchedStepsAndIngredients.success).toBe(false);
  });

  it('should validate RecipeResponseSchema and RecipeListQuerySchema', () => {
    const { validRecipe } = setup();

    const response = RecipeResponseSchema.safeParse({
      ...validRecipe,
      id: '550e8400-e29b-41d4-a716-446655440000',
      ownerUserId: '550e8400-e29b-41d4-a716-446655440001',
      householdId: null,
      perPortionMacrosOverride: null,
      cachedPerPortionMacros: { kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 },
      createdAt: '2026-12-06T12:00:00.000Z',
      updatedAt: '2026-12-06T12:00:00.000Z',
    });
    expect(response.success).toBe(true);

    const query = RecipeListQuerySchema.parse({
      search: '  shakshuka ',
      slot: 'breakfast',
      tag: ' #quick ',
    });
    expect(query).toEqual({
      search: 'shakshuka',
      slot: 'breakfast',
      tag: '#quick',
    });

    const emptyQuery = RecipeListQuerySchema.parse({ search: '   ', tag: '' });
    expect(emptyQuery).toEqual({ search: undefined, tag: undefined });

    expect(RecipeListQuerySchema.safeParse({ slot: 'dessert' }).success).toBe(false);
  });

  it('should validate dependsOnStepId against step.order rather than array position', () => {
    const { validRecipe } = setup();

    const backwardByOrder = CreateRecipeSchema.safeParse({
      ...validRecipe,
      steps: [
        {
          id: 'step-2',
          order: 1,
          stepText: 'Poach eggs.',
          dependsOnStepId: 'step-1',
          ingredientIds: [],
        },
        {
          id: 'step-1',
          order: 0,
          stepText: 'Simmer sauce.',
          ingredientIds: ['ing-1'],
        },
      ],
    });
    expect(backwardByOrder.success).toBe(true);

    const forwardByOrder = CreateRecipeSchema.safeParse({
      ...validRecipe,
      steps: [
        {
          id: 'step-2',
          order: 1,
          stepText: 'Simmer sauce.',
          ingredientIds: ['ing-1'],
        },
        {
          id: 'step-1',
          order: 0,
          stepText: 'Cannot depend on higher order step.',
          dependsOnStepId: 'step-2',
          ingredientIds: [],
        },
      ],
    });
    expect(forwardByOrder.success).toBe(false);
  });

  it('should validate RecipePdfQuerySchema with coerced fractional portions, unit, and lang', () => {
    expect(RecipePdfQuerySchema.parse({})).toEqual({});

    expect(
      RecipePdfQuerySchema.parse({
        portions: '0.333333',
        unit: 'piece',
        lang: 'pl',
      })
    ).toEqual({
      portions: 0.333333,
      unit: 'piece',
      lang: 'pl',
    });

    expect(RecipePdfQuerySchema.safeParse({ portions: '0' }).success).toBe(false);
    expect(RecipePdfQuerySchema.safeParse({ portions: '-2' }).success).toBe(false);
    expect(RecipePdfQuerySchema.safeParse({ portions: 'abc' }).success).toBe(false);
    expect(RecipePdfQuerySchema.safeParse({ portions: '1001' }).success).toBe(false);
    expect(RecipePdfQuerySchema.safeParse({ unit: 'cup' }).success).toBe(false);
    expect(RecipePdfQuerySchema.safeParse({ lang: 'de' }).success).toBe(false);
  });

  it('should reject non-HTTP(S) schemes on recipe and import URLs', () => {
    const { validRecipe } = setup();

    for (const badUrl of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,<script>']) {
      expect(CreateRecipeSchema.safeParse({ ...validRecipe, sourceUrl: badUrl }).success).toBe(false);
      expect(CreateRecipeSchema.safeParse({ ...validRecipe, sourceAuthorUrl: badUrl }).success).toBe(false);
      expect(CreateRecipeSchema.safeParse({ ...validRecipe, imageUrl: badUrl }).success).toBe(false);
    }

    expect(
      CreateRecipeSchema.safeParse({
        ...validRecipe,
        sourceUrl: 'http://example.com/recipe',
        sourceAuthorUrl: 'https://example.com/author',
        imageUrl: 'http://127.0.0.1:9/broken-shakshuka.jpg',
      }).success
    ).toBe(true);
  });
});
