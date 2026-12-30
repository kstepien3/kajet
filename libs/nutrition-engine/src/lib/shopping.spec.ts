import { describe, expect, it } from 'vitest';

import type { PlannedShoppingSource, ShoppingAggregationSource } from '../index.js';
import {
  aggregateShoppingIngredients,
  formatShoppingQuantity,
  normalizeCompatibleShoppingUnit,
  stapleIdentitiesMatch,
} from '../index.js';

const ENTRY_A = '550e8400-e29b-41d4-a716-446655440001';
const ENTRY_B = '550e8400-e29b-41d4-a716-446655440002';
const ENTRY_C = '550e8400-e29b-41d4-a716-446655440003';

function recipeSource(overrides: Partial<PlannedShoppingSource> = {}): PlannedShoppingSource {
  return {
    memberId: 'member-1',
    label: 'Monday pasta',
    baseServings: 2,
    cookPortions: 2,
    ingredients: [{ id: 'ing-1', name: 'Flour', quantity: 200, unit: 'g', aisle: 'dry_goods' }],
    ...overrides,
  };
}

describe('normalizeCompatibleShoppingUnit', () => {
  it('should convert tbsp, tsp, and ml quantities into a single ml unit', () => {
    expect(normalizeCompatibleShoppingUnit(2, 'tbsp')).toEqual({ quantity: 30, unit: 'ml' });
    expect(normalizeCompatibleShoppingUnit(3, 'tsp')).toEqual({ quantity: 15, unit: 'ml' });
    expect(normalizeCompatibleShoppingUnit(250, 'ml')).toEqual({ quantity: 250, unit: 'ml' });
  });

  it('should leave g, pcs, and pinch quantities unchanged', () => {
    expect(normalizeCompatibleShoppingUnit(500, 'g')).toEqual({ quantity: 500, unit: 'g' });
    expect(normalizeCompatibleShoppingUnit(2, 'pcs')).toEqual({ quantity: 2, unit: 'pcs' });
    expect(normalizeCompatibleShoppingUnit(1, 'pinch')).toEqual({ quantity: 1, unit: 'pinch' });
  });

  it('should reject negative or non-finite quantities', () => {
    expect(() => normalizeCompatibleShoppingUnit(-1, 'g')).toThrow(RangeError);
    expect(() => normalizeCompatibleShoppingUnit(Number.NaN, 'ml')).toThrow(RangeError);
  });
});

describe('formatShoppingQuantity', () => {
  it('should display grams and milliliters of 1000 and above as kg and l with trimmed decimals', () => {
    expect(formatShoppingQuantity(1000, 'g')).toBe('1 kg');
    expect(formatShoppingQuantity(1500, 'g')).toBe('1.5 kg');
    expect(formatShoppingQuantity(1240, 'g')).toBe('1.2 kg');
    expect(formatShoppingQuantity(1000, 'ml')).toBe('1 l');
    expect(formatShoppingQuantity(1500, 'ml')).toBe('1.5 l');
  });

  it('should round g and ml displays below 1000 to whole numbers', () => {
    expect(formatShoppingQuantity(250, 'g')).toBe('250 g');
    expect(formatShoppingQuantity(250.6, 'g')).toBe('251 g');
    expect(formatShoppingQuantity(999, 'ml')).toBe('999 ml');
    expect(formatShoppingQuantity(0, 'g')).toBe('0 g');
  });

  it('should show up to one decimal for other units', () => {
    expect(formatShoppingQuantity(2.5, 'pcs')).toBe('2.5 pcs');
    expect(formatShoppingQuantity(3, 'pcs')).toBe('3 pcs');
    expect(formatShoppingQuantity(0.5, 'pinch')).toBe('0.5 pinch');
    expect(formatShoppingQuantity(1, 'tbsp')).toBe('1 tbsp');
    expect(formatShoppingQuantity(1.25, 'tsp')).toBe('1.3 tsp');
  });

  it('should honor translated unit labels including kg and l', () => {
    expect(formatShoppingQuantity(1000, 'g', { kg: 'kilogram' })).toBe('1 kilogram');
    expect(formatShoppingQuantity(500, 'ml', { ml: 'milliliters' })).toBe('500 milliliters');
    expect(formatShoppingQuantity(2, 'pcs', { pcs: 'szt.' })).toBe('2 szt.');
  });

  it('should reject negative or non-finite quantities', () => {
    expect(() => formatShoppingQuantity(-5, 'g')).toThrow(RangeError);
    expect(() => formatShoppingQuantity(Number.NaN, 'ml')).toThrow(RangeError);
  });
});

describe('aggregateShoppingIngredients unit merging', () => {
  it('should merge tbsp, tsp, and ml contributions into one ml row keeping original source units', () => {
    const list = aggregateShoppingIngredients([
      recipeSource({
        mealPlanEntryId: ENTRY_A,
        planDate: '2026-12-28',
        ingredients: [
          { id: 'ing-oil', productId: 'prod-oil', name: 'Olive oil', quantity: 1, unit: 'tbsp', aisle: 'spices' },
        ],
      }),
      recipeSource({
        memberId: 'member-2',
        label: 'Tuesday salad',
        mealPlanEntryId: ENTRY_B,
        planDate: '2026-12-29',
        ingredients: [
          { id: 'ing-oil-2', productId: 'prod-oil', name: 'Olive oil', quantity: 2, unit: 'tsp', aisle: 'spices' },
        ],
      }),
    ]);

    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      key: 'product:prod-oil|ml',
      name: 'Olive oil',
      quantity: 25,
      unit: 'ml',
      memberIds: ['member-1', 'member-2'],
    });
    expect(list[0]?.sources).toEqual([
      {
        kind: 'recipe',
        label: 'Monday pasta',
        quantity: 1,
        unit: 'tbsp',
        planDate: '2026-12-28',
        mealPlanEntryId: ENTRY_A,
      },
      {
        kind: 'recipe',
        label: 'Tuesday salad',
        quantity: 2,
        unit: 'tsp',
        planDate: '2026-12-29',
        mealPlanEntryId: ENTRY_B,
      },
    ]);
  });

  it('should keep g, pcs, and pinch contributions in separate rows', () => {
    const list = aggregateShoppingIngredients([
      recipeSource({
        ingredients: [
          { id: 'eggs-g', name: 'Eggs', quantity: 100, unit: 'g', aisle: 'dairy' },
          { id: 'eggs-pcs', name: 'Eggs', quantity: 2, unit: 'pcs', aisle: 'dairy' },
          { id: 'eggs-pinch', name: 'Eggs', quantity: 1, unit: 'pinch', aisle: 'dairy' },
        ],
      }),
    ]);

    expect(list.map(item => item.key)).toEqual(['name:eggs|g', 'name:eggs|pcs', 'name:eggs|pinch']);
  });

  it('should round stored merged quantities to 2 decimals', () => {
    const list = aggregateShoppingIngredients([
      recipeSource({ ingredients: [{ id: 'stock-1', name: 'Stock', quantity: 0.1, unit: 'ml', aisle: 'dry_goods' }] }),
      recipeSource({
        memberId: 'member-2',
        ingredients: [{ id: 'stock-2', name: 'Stock', quantity: 0.2, unit: 'ml', aisle: 'dry_goods' }],
      }),
    ]);

    expect(list[0]?.quantity).toBe(0.3);
  });
});

describe('aggregateShoppingIngredients compound expansion', () => {
  it('should expand recipe-linked components scaled by eatGrams, gramsPerPortion, baseServings, and cookPortions', () => {
    const list = aggregateShoppingIngredients([
      {
        memberId: 'member-1',
        label: 'Sunday stew',
        cookPortions: 2,
        components: [
          {
            label: 'Goulash',
            recipeId: '550e8400-e29b-41d4-a716-446655440010',
            eatGrams: 100,
            gramsPerPortion: 200,
            baseServings: 2,
            ingredients: [
              { id: 'beef', name: 'Beef', quantity: 300, unit: 'g', aisle: 'meat_fish' },
              { id: 'paprika', name: 'Paprika', quantity: 1, unit: 'tbsp', aisle: 'spices' },
            ],
          },
        ],
      },
    ]);

    expect(list.map(item => [item.key, item.quantity, item.unit])).toEqual([
      ['name:beef|g', 150, 'g'],
      ['name:paprika|ml', 7.5, 'ml'],
    ]);
    expect(list[0]?.sources).toEqual([{ kind: 'compound', label: 'Goulash', quantity: 150, unit: 'g' }]);
  });

  it('should fall back to grams for components without usable recipe metadata', () => {
    const list = aggregateShoppingIngredients([
      {
        memberId: 'member-1',
        label: 'Leftovers plate',
        cookPortions: 1.5,
        components: [
          { label: "Grandma's goulash", eatGrams: 200 },
          { label: 'Cheese', productId: 'prod-cheese', eatGrams: 50, aisle: 'dairy' },
          {
            label: 'Unscaled stew',
            recipeId: '550e8400-e29b-41d4-a716-446655440011',
            eatGrams: 100,
            gramsPerPortion: 0,
            baseServings: 2,
            ingredients: [{ id: 'x', name: 'X', quantity: 10, unit: 'g', aisle: 'other' }],
          },
        ],
      },
    ]);

    expect(list.map(item => [item.key, item.quantity, item.unit, item.aisle])).toEqual([
      ["name:grandma's goulash|g", 300, 'g', 'other'],
      ['product:prod-cheese|g', 75, 'g', 'dairy'],
      ['name:unscaled stew|g', 150, 'g', 'other'],
    ]);
  });

  it('should not throw when a recipe-linked component has zero eatGrams or zero cookPortions', () => {
    const component = {
      label: 'Goulash',
      recipeId: '550e8400-e29b-41d4-a716-446655440010',
      eatGrams: 0,
      gramsPerPortion: 200,
      baseServings: 2,
      ingredients: [{ id: 'beef', name: 'Beef', quantity: 300, unit: 'g' as const, aisle: 'meat_fish' }],
    };

    expect(
      aggregateShoppingIngredients([
        { memberId: 'member-1', label: 'Zero grams', cookPortions: 1, components: [component] },
        {
          memberId: 'member-1',
          label: 'Zero portions',
          cookPortions: 0,
          components: [{ ...component, eatGrams: 100 }],
        },
      ])
    ).toMatchObject([{ key: 'name:goulash|g', quantity: 0, unit: 'g', aisle: 'other' }]);
  });
});

describe('stapleIdentitiesMatch', () => {
  it('should match by productId first and otherwise by trimmed lowercase name', () => {
    expect(stapleIdentitiesMatch({ productId: 'p1', name: 'Olive oil' }, { productId: 'p1', name: 'Oil' })).toBe(true);
    expect(stapleIdentitiesMatch({ productId: 'p1', name: 'Salt' }, { productId: 'p2', name: '  salt ' })).toBe(true);
    expect(stapleIdentitiesMatch({ productId: 'p1', name: 'Salt' }, { productId: 'p2', name: 'Pepper' })).toBe(false);
    expect(stapleIdentitiesMatch({ productId: null, name: 'Pepper' }, { name: 'pepper' })).toBe(true);
  });
});

describe('aggregateShoppingIngredients pantry exclusion', () => {
  it('should exclude staples matched by productId or trimmed lowercase name and keep the rest', () => {
    const list = aggregateShoppingIngredients(
      [
        recipeSource({
          ingredients: [
            { id: 'flour', productId: 'prod-flour', name: 'Flour', quantity: 200, unit: 'g', aisle: 'dry_goods' },
            { id: 'salt', productId: 'prod-salt', name: 'Table salt', quantity: 5, unit: 'g', aisle: 'spices' },
            { id: 'pepper', name: 'Black pepper', quantity: 2, unit: 'tsp', aisle: 'spices' },
          ],
        }),
      ],
      [{ productId: 'prod-flour', name: 'Something else' }, { name: '  TABLE SALT  ' }]
    );

    expect(list.map(item => item.name)).toEqual(['Black pepper']);
  });

  it('should exclude compound fallback components through the same matching', () => {
    const list = aggregateShoppingIngredients(
      [
        {
          memberId: 'member-1',
          label: 'Simple plate',
          cookPortions: 1,
          components: [
            { label: 'Olive oil', productId: 'prod-oil', eatGrams: 20 },
            { label: 'Bread', eatGrams: 80 },
          ],
        },
      ],
      [{ name: 'olive oil' }]
    );

    expect(list.map(item => item.name)).toEqual(['Bread']);
  });
});

describe('aggregateShoppingIngredients provenance and keys', () => {
  it('should attach per-entry provenance with unique memberIds per aggregated item', () => {
    const list = aggregateShoppingIngredients([
      recipeSource({
        label: 'Monday pasta',
        planDate: '2026-12-28',
        mealPlanEntryId: ENTRY_A,
        ingredients: [{ id: 'f1', name: 'Flour', quantity: 200, unit: 'g', aisle: 'dry_goods' }],
      }),
      recipeSource({
        memberId: 'member-2',
        label: 'Tuesday pizza',
        planDate: '2026-12-29',
        mealPlanEntryId: ENTRY_B,
        ingredients: [{ id: 'f2', name: 'Flour', quantity: 100, unit: 'g', aisle: 'dry_goods' }],
      }),
      recipeSource({
        label: 'Sunday focaccia',
        planDate: '2026-12-27',
        mealPlanEntryId: ENTRY_C,
        ingredients: [{ id: 'f3', name: 'Flour', quantity: 50, unit: 'g', aisle: 'dry_goods' }],
      }),
    ]);

    expect(list[0]?.quantity).toBe(350);
    expect(list[0]?.memberIds).toEqual(['member-1', 'member-2']);
    expect(list[0]?.sources.map(source => [source.label, source.quantity, source.mealPlanEntryId])).toEqual([
      ['Monday pasta', 200, ENTRY_A],
      ['Tuesday pizza', 100, ENTRY_B],
      ['Sunday focaccia', 50, ENTRY_C],
    ]);
  });

  it('should keep memberIds unique when one member contributes several entries', () => {
    const list = aggregateShoppingIngredients([
      recipeSource({ planDate: '2026-12-28' }),
      recipeSource({ label: 'Midweek pasta', planDate: '2026-12-30' }),
    ]);

    expect(list[0]?.memberIds).toEqual(['member-1']);
    expect(list[0]?.sources).toHaveLength(2);
  });

  it('should emit deterministic aggregation keys from identity and canonical unit', () => {
    const build = (): ShoppingAggregationSource[] => [
      recipeSource({
        ingredients: [
          { id: 'oil', productId: 'prod-oil', name: 'Olive oil', quantity: 1, unit: 'tbsp', aisle: 'spices' },
        ],
      }),
      recipeSource({
        ingredients: [{ id: 'oil-name', name: '  Olive Oil ', quantity: 2, unit: 'g', aisle: 'spices' }],
      }),
    ];

    const first = aggregateShoppingIngredients(build());
    const second = aggregateShoppingIngredients(build());

    expect(first.map(item => item.key)).toEqual(second.map(item => item.key));
    expect(first.map(item => item.key)).toEqual(['product:prod-oil|ml', 'name:olive oil|g']);
  });

  it('should skip eatingOut and quick entries', () => {
    const list = aggregateShoppingIngredients([recipeSource({ eatingOut: true }), recipeSource({ quick: true })]);

    expect(list).toEqual([]);
  });
});
