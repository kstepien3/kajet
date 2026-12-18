import { describe, expect, it } from 'vitest';

import { macrosPer100gFromPortion, scaleStepIngredients } from '../index.js';

describe('scaleStepIngredients', () => {
  const ingredients = [
    { id: 'ing-1', name: 'Onion', quantity: 100, unit: 'g' as const, aisle: 'produce' },
    { id: 'ing-2', name: 'Olive oil', quantity: 30, unit: 'ml' as const, aisle: 'dry_goods' },
    { id: 'ing-3', name: 'Tomato', quantity: 200, unit: 'g' as const, aisle: 'produce' },
  ];

  it('should scale an ingredientIds-only step by the full recipe quantity', () => {
    const scaled = scaleStepIngredients({ ingredientIds: ['ing-1'], stepText: 'Sweat the onion.' }, ingredients, 2, 3);

    expect(scaled).toEqual([
      { id: 'ing-1', name: 'Onion', quantity: 100, unit: 'g', aisle: 'produce', scaledQuantity: 150 },
    ]);
  });

  it('should sum step-specific @mention quantities per ingredient and scale them', () => {
    const stepText = 'Add @{ing:ing-1|50} then @{ing:ing-1|30}, finish with @{ing:ing-3|100}.';
    const scaled = scaleStepIngredients({ ingredientIds: [], stepText }, ingredients, 2, 3);

    expect(scaled.map(item => [item.id, item.scaledQuantity])).toEqual([
      ['ing-1', 120],
      ['ing-3', 150],
    ]);
  });

  it('should fall back to the full recipe quantity for a quantity-less @mention', () => {
    const scaled = scaleStepIngredients({ ingredientIds: [], stepText: 'Warm the @{ing:ing-2}.' }, ingredients, 2, 3);

    expect(scaled).toEqual([
      { id: 'ing-2', name: 'Olive oil', quantity: 30, unit: 'ml', aisle: 'dry_goods', scaledQuantity: 45 },
    ]);
  });

  it('should prefer a quantity-bearing @mention over the full recipe quantity when both apply', () => {
    const scaled = scaleStepIngredients(
      { ingredientIds: ['ing-1', 'ing-2'], stepText: 'Soften @{ing:ing-1|40} first.' },
      ingredients,
      2,
      3
    );

    expect(scaled.map(item => [item.id, item.scaledQuantity])).toEqual([
      ['ing-1', 60],
      ['ing-2', 45],
    ]);
  });

  it('should union ingredientIds and mentions without duplicates', () => {
    const scaled = scaleStepIngredients(
      { ingredientIds: ['ing-2'], stepText: 'Add @{ing:ing-3|80} to the @{ing:ing-2}.' },
      ingredients,
      2,
      3
    );

    expect(scaled.map(item => item.id)).toEqual(['ing-2', 'ing-3']);
    expect(scaled.map(item => item.scaledQuantity)).toEqual([45, 120]);
  });

  it('should ignore stale ingredient ids missing from the recipe', () => {
    const scaled = scaleStepIngredients(
      { ingredientIds: ['ing-1', 'ing-stale'], stepText: 'Garnish with @{ing:ing-gone|10}.' },
      ingredients,
      2,
      3
    );

    expect(scaled.map(item => item.id)).toEqual(['ing-1']);
  });

  it('should return an empty list when the step references no known ingredients', () => {
    const scaled = scaleStepIngredients({ ingredientIds: [], stepText: 'Let it rest.' }, ingredients, 2, 3);
    expect(scaled).toEqual([]);
  });

  it('should reject non-positive baseServings or cookPortions', () => {
    const step = { ingredientIds: ['ing-1'], stepText: 'Cook.' };
    expect(() => scaleStepIngredients(step, ingredients, 0, 3)).toThrow(RangeError);
    expect(() => scaleStepIngredients(step, ingredients, 2, 0)).toThrow(RangeError);
  });
});

describe('macrosPer100gFromPortion', () => {
  it('should derive per-100g macros by scaling per-portion macros with 100 / gramsPerPortion', () => {
    expect(macrosPer100gFromPortion({ kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 }, 200)).toEqual({
      kcal: 195,
      proteinG: 11,
      carbsG: 13,
      fatG: 10.5,
    });

    // Same expression the callers compute, so fractional factors compare exactly.
    const perPortion = { kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 };
    expect(macrosPer100gFromPortion(perPortion, 340)).toEqual({
      kcal: 390 * (100 / 340),
      proteinG: 22 * (100 / 340),
      carbsG: 26 * (100 / 340),
      fatG: 21 * (100 / 340),
    });
  });

  it('should return null when the macros or a positive gramsPerPortion are missing', () => {
    const perPortion = { kcal: 100, proteinG: 5, carbsG: 10, fatG: 2 };

    expect(macrosPer100gFromPortion(null, 200)).toBeNull();
    expect(macrosPer100gFromPortion(undefined, 200)).toBeNull();
    expect(macrosPer100gFromPortion(perPortion, undefined)).toBeNull();
    expect(macrosPer100gFromPortion(perPortion, 0)).toBeNull();
    expect(macrosPer100gFromPortion(perPortion, -50)).toBeNull();
    expect(macrosPer100gFromPortion(perPortion, Number.NaN)).toBeNull();
  });
});
