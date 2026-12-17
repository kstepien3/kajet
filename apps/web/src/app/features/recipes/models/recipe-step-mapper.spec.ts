import type { RecipeIngredient } from '@kajet/shared-contracts';

import { toScalableIngredients, toStepMentionIngredients, toStepTimerMinutes } from './recipe-step-mapper';

describe('recipe-step-mapper', () => {
  function setup(): { ingredients: readonly RecipeIngredient[] } {
    return {
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Olive oil',
          quantity: 10,
          unit: 'ml',
          aisle: 'dry_goods',
          optional: false,
          isStaple: true,
        },
        {
          id: 'ing-2',
          productId: 'prod-tomato',
          quantity: 400,
          unit: 'g',
          aisle: 'produce',
          optional: true,
          isStaple: false,
        },
        {
          id: 'ing-3',
          quantity: 1,
          unit: 'pcs',
          aisle: 'other',
          optional: false,
          isStaple: false,
        },
      ],
    };
  }

  it('should map recipe ingredients to scalable ingredients with display name fallbacks', () => {
    const { ingredients } = setup();

    const result = toScalableIngredients(ingredients, 'Ingredient');

    expect(result).toEqual([
      {
        id: 'ing-1',
        productId: undefined,
        name: 'Olive oil',
        quantity: 10,
        unit: 'ml',
        aisle: 'dry_goods',
        optional: false,
      },
      {
        id: 'ing-2',
        productId: 'prod-tomato',
        name: 'prod-tomato',
        quantity: 400,
        unit: 'g',
        aisle: 'produce',
        optional: true,
      },
      {
        id: 'ing-3',
        productId: undefined,
        name: 'Ingredient',
        quantity: 1,
        unit: 'pcs',
        aisle: 'other',
        optional: false,
      },
    ]);
  });

  it('should map recipe ingredients to step mention inputs using translated unit keys', () => {
    const { ingredients } = setup();

    const result = toStepMentionIngredients(ingredients, key => `t(${key})`);

    expect(result).toEqual([
      { id: 'ing-1', name: 'Olive oil', unit: 'ml', unitLabel: 't(INGREDIENT_UNIT.ML)' },
      { id: 'ing-2', name: 'prod-tomato', unit: 'g', unitLabel: 't(INGREDIENT_UNIT.G)' },
      { id: 'ing-3', name: 't(RECIPES.INGREDIENT_FALLBACK)', unit: 'pcs', unitLabel: 't(INGREDIENT_UNIT.PCS)' },
    ]);
  });

  it('should convert timerSeconds to at least 1 minute or null when absent', () => {
    expect(toStepTimerMinutes(undefined)).toBeNull();
    expect(toStepTimerMinutes(20)).toBe(1);
    expect(toStepTimerMinutes(360)).toBe(6);
  });
});
