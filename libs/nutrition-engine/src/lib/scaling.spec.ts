import { describe, expect, it } from 'vitest';

import { scaleStepIngredients } from '../index.js';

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
