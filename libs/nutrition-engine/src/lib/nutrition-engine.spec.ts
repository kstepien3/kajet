import { describe, expect, it } from 'vitest';
import {
  aggregateShoppingIngredients,
  calculateMacrosFromPer100,
  calculateRecipeMealMacros,
  resolveEatPortionMultiplier,
  roundToHalfStep,
  scaleIngredientsForCookPortions,
  sumMacros,
} from '../index.js';

describe('nutrition-engine', () => {
  it('rounds cook portions to 0.5 steps', () => {
    expect(roundToHalfStep(1.26)).toBe(1.5);
    expect(roundToHalfStep(0.2)).toBe(0.5);
    expect(() => roundToHalfStep(0)).toThrow(RangeError);
  });

  it('scales recipe ingredients by cookPortions / baseServings', () => {
    const scaled = scaleIngredientsForCookPortions(
      [
        {
          id: '1',
          name: 'Oats',
          quantity: 100,
          unit: 'g',
          aisle: 'dry_goods',
        },
      ],
      2,
      2.5,
    );

    expect(scaled[0]?.scaledQuantity).toBe(125);
  });

  it('converts piece, g, and ml Eat Portions to recipe portion multipliers', () => {
    const conversions = {
      piecesPerPortion: 2,
      gramsPerPortion: 180,
      gramsPerPiece: 90,
      mlPerPortion: 250,
    };

    expect(resolveEatPortionMultiplier(1.5, 'portion', conversions)).toBe(1.5);
    expect(resolveEatPortionMultiplier(3, 'piece', conversions)).toBe(1.5);
    expect(resolveEatPortionMultiplier(90, 'g', conversions)).toBe(0.5);
    expect(resolveEatPortionMultiplier(500, 'ml', conversions)).toBe(2);
  });

  it('calculates personal macros separately from household cookPortions', () => {
    // Example: user eats 2 out of 8 puff pastry pinwheels (2 pcs = 1 portion)
    const macros = calculateRecipeMealMacros(
      { kcal: 320, proteinG: 8.5, carbsG: 34, fatG: 16.5 },
      2,
      'piece',
      { piecesPerPortion: 2 },
    );

    expect(macros).toEqual({
      kcal: 320,
      proteinG: 8.5,
      carbsG: 34,
      fatG: 16.5,
    });
  });

  it('computes compound meal component macros and daily sum', () => {
    const stew = calculateMacrosFromPer100(
      { kcal: 140, proteinG: 14, carbsG: 6, fatG: 6.5 },
      200,
    );
    const potatoes = calculateMacrosFromPer100(
      { kcal: 77, proteinG: 2, carbsG: 17, fatG: 0.1 },
      200,
    );

    expect(sumMacros([stew, potatoes])).toEqual({
      kcal: 434,
      proteinG: 32,
      carbsG: 46,
      fatG: 13.2,
    });
  });

  it('aggregates shopping ingredients across members and excludes eatingOut', () => {
    const list = aggregateShoppingIngredients([
      {
        memberId: 'member-1',
        eatingOut: false,
        baseServings: 2,
        cookPortions: 3,
        ingredients: [
          {
            id: 'i1',
            productId: 'prod-milk',
            name: 'Milk',
            quantity: 200,
            unit: 'ml',
            aisle: 'dairy',
          },
        ],
      },
      {
        memberId: 'member-2',
        eatingOut: false,
        baseServings: 1,
        cookPortions: 1,
        ingredients: [
          {
            id: 'i2',
            productId: 'prod-milk',
            name: 'Milk',
            quantity: 100,
            unit: 'ml',
            aisle: 'dairy',
          },
        ],
      },
      {
        memberId: 'member-3',
        eatingOut: true,
        baseServings: 1,
        cookPortions: 2,
        ingredients: [
          {
            id: 'i3',
            productId: 'prod-milk',
            name: 'Milk',
            quantity: 500,
            unit: 'ml',
            aisle: 'dairy',
          },
        ],
      },
    ]);

    expect(list).toEqual([
      {
        key: 'product:prod-milk|ml',
        productId: 'prod-milk',
        name: 'Milk',
        quantity: 400,
        unit: 'ml',
        aisle: 'dairy',
        memberIds: ['member-1', 'member-2'],
      },
    ]);
  });
});
