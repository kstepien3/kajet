import { describe, expect, it } from 'vitest';

import {
  AddPantryToShoppingListSchema,
  CreateManualShoppingItemSchema,
  CreatePantryStapleSchema,
  PantryStapleSchema,
  PantryStaplesQuerySchema,
  ShoppingItemSourceSchema,
  ShoppingListItemSchema,
  ShoppingListQuerySchema,
  ShoppingListResponseSchema,
  UpdateManualShoppingItemSchema,
  UpdatePantryStapleSchema,
  UpdateShoppingItemCheckSchema,
} from '../index';

const HOUSEHOLD_ID = '550e8400-e29b-41d4-a716-446655440002';
const MEMBER_ID = '550e8400-e29b-41d4-a716-446655440003';

function shoppingItemRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: '550e8400-e29b-41d4-a716-446655440001',
    householdId: HOUSEHOLD_ID,
    aggregationKey: 'product:prod-milk|ml',
    name: 'Milk',
    quantity: 400,
    unit: 'ml',
    aisle: 'dairy',
    checked: false,
    isManual: false,
    memberIds: [MEMBER_ID],
    pantryStapleId: null,
    sources: [],
    ...overrides,
  };
}

describe('ShoppingListQuerySchema', () => {
  it('should default dates to the rolling 7-day window starting at anchorDate', () => {
    const parsed = ShoppingListQuerySchema.parse({ anchorDate: '2026-12-28' });

    expect(parsed.anchorDate).toBe('2026-12-28');
    expect(parsed.dates).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });

  it('should default dates spanning an ISO week and year boundary', () => {
    const parsed = ShoppingListQuerySchema.parse({ anchorDate: '2026-12-29' });

    expect(parsed.dates).toEqual([
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
      '2027-01-04',
    ]);
  });

  it('should split comma-separated dates, dedupe, and sort them', () => {
    const parsed = ShoppingListQuerySchema.parse({
      anchorDate: '2026-12-28',
      dates: '2027-01-02, 2026-12-30 ,2026-12-30',
    });

    expect(parsed.dates).toEqual(['2026-12-30', '2027-01-02']);
  });

  it('should accept repeated query params as an array and flatten comma-separated entries', () => {
    const parsed = ShoppingListQuerySchema.parse({
      anchorDate: '2026-12-28',
      dates: ['2027-01-02', '2026-12-30,2026-12-31'],
    });

    expect(parsed.dates).toEqual(['2026-12-30', '2026-12-31', '2027-01-02']);
  });

  it('should accept fewer or more than 7 selected dates', () => {
    const single = ShoppingListQuerySchema.parse({ anchorDate: '2026-12-28', dates: '2026-12-30' });
    expect(single.dates).toEqual(['2026-12-30']);

    const nine = ShoppingListQuerySchema.parse({
      anchorDate: '2026-12-28',
      dates: [
        '2026-12-28',
        '2026-12-29',
        '2026-12-30',
        '2026-12-31',
        '2027-01-01',
        '2027-01-02',
        '2027-01-03',
        '2027-01-04',
        '2027-01-05',
      ],
    });
    expect(nine.dates).toHaveLength(9);
  });

  it('should fall back to the default window for empty date tokens', () => {
    expect(ShoppingListQuerySchema.parse({ anchorDate: '2026-12-28', dates: '' }).dates).toHaveLength(7);
    expect(ShoppingListQuerySchema.parse({ anchorDate: '2026-12-28', dates: ' , ' }).dates).toHaveLength(7);
    expect(ShoppingListQuerySchema.parse({ anchorDate: '2026-12-28', dates: [] }).dates).toHaveLength(7);
  });

  it('should reject malformed anchorDate or dates', () => {
    expect(ShoppingListQuerySchema.safeParse({}).success).toBe(false);
    expect(ShoppingListQuerySchema.safeParse({ anchorDate: '28-12-2026' }).success).toBe(false);
    expect(ShoppingListQuerySchema.safeParse({ anchorDate: '2026-12-28', dates: '30-12-2026' }).success).toBe(false);
    expect(ShoppingListQuerySchema.safeParse({ anchorDate: '2026-12-28', dates: ['2026-12-30', 'oops'] }).success).toBe(
      false
    );
  });
});

describe('shopping item contracts', () => {
  it('should validate a recipe source with provenance fields', () => {
    const parsed = ShoppingItemSourceSchema.parse({
      kind: 'recipe',
      label: 'Monday pasta',
      quantity: 200,
      unit: 'g',
      planDate: '2026-12-28',
      mealPlanEntryId: '550e8400-e29b-41d4-a716-446655440001',
    });

    expect(parsed.kind).toBe('recipe');
  });

  it('should validate manual and pantry sources carrying a shoppingListItemId', () => {
    expect(
      ShoppingItemSourceSchema.safeParse({
        kind: 'manual',
        label: 'Milk',
        quantity: 1,
        unit: 'pcs',
        shoppingListItemId: '550e8400-e29b-41d4-a716-446655440004',
      }).success
    ).toBe(true);
    expect(
      ShoppingItemSourceSchema.safeParse({
        kind: 'pantry',
        label: 'Olive oil',
        quantity: 2,
        unit: 'tbsp',
      }).success
    ).toBe(true);
  });

  it('should reject unknown source kinds, empty labels, and display-only units', () => {
    expect(ShoppingItemSourceSchema.safeParse({ kind: 'staple', label: 'Salt', quantity: 1, unit: 'g' }).success).toBe(
      false
    );
    expect(ShoppingItemSourceSchema.safeParse({ kind: 'recipe', label: '  ', quantity: 1, unit: 'g' }).success).toBe(
      false
    );
    expect(ShoppingItemSourceSchema.safeParse({ kind: 'recipe', label: 'Soup', quantity: 1, unit: 'l' }).success).toBe(
      false
    );
    expect(ShoppingItemSourceSchema.safeParse({ kind: 'recipe', label: 'Soup', quantity: 0, unit: 'g' }).success).toBe(
      false
    );
  });

  it('should validate a shopping item row with sources and a nullable pantryStapleId', () => {
    const parsed = ShoppingListItemSchema.parse(
      shoppingItemRow({
        sources: [
          { kind: 'recipe', label: 'Monday pasta', quantity: 200, unit: 'g' },
          { kind: 'manual', label: 'Milk', quantity: 1, unit: 'pcs', shoppingListItemId: MEMBER_ID },
        ],
      })
    );

    expect(parsed.pantryStapleId).toBeNull();
    expect(parsed.sources).toHaveLength(2);
  });

  it('should validate a shopping item row linked to a pantry staple', () => {
    const parsed = ShoppingListItemSchema.parse(shoppingItemRow({ pantryStapleId: MEMBER_ID }));
    expect(parsed.pantryStapleId).toBe(MEMBER_ID);
  });

  it('should reject rows missing sources or carrying a malformed pantryStapleId', () => {
    const withoutSources = shoppingItemRow();
    delete withoutSources['sources'];
    expect(ShoppingListItemSchema.safeParse(withoutSources).success).toBe(false);
    expect(ShoppingListItemSchema.safeParse(shoppingItemRow({ pantryStapleId: 'not-a-uuid' })).success).toBe(false);
  });

  it('should validate the full shopping list response', () => {
    const parsed = ShoppingListResponseSchema.parse({
      anchorDate: '2026-12-28',
      dates: ['2026-12-28', '2026-12-29'],
      plannedMealsCount: 3,
      dayMealCounts: { '2026-12-28': 2, '2026-12-29': 1 },
      toBuyCount: 5,
      items: [shoppingItemRow()],
    });

    expect(parsed.items).toHaveLength(1);
  });

  it('should reject a response with non-integer counts or invalid items', () => {
    const base = {
      anchorDate: '2026-12-28',
      dates: ['2026-12-28'],
      plannedMealsCount: 1,
      dayMealCounts: { '2026-12-28': 1 },
      toBuyCount: 1,
      items: [shoppingItemRow()],
    };

    expect(ShoppingListResponseSchema.safeParse({ ...base, plannedMealsCount: 1.5 }).success).toBe(false);
    expect(ShoppingListResponseSchema.safeParse({ ...base, dayMealCounts: { '2026-12-28': -1 } }).success).toBe(false);
    expect(ShoppingListResponseSchema.safeParse({ ...base, items: [{ name: 'Milk' }] }).success).toBe(false);
  });
});

describe('manual item and check contracts', () => {
  it('should default manual item fields and require anchorDate', () => {
    const parsed = CreateManualShoppingItemSchema.parse({ name: 'Milk', anchorDate: '2026-12-28' });

    expect(parsed).toEqual({ name: 'Milk', anchorDate: '2026-12-28', quantity: 1, unit: 'pcs', aisle: 'other' });
    expect(CreateManualShoppingItemSchema.safeParse({ name: 'Milk' }).success).toBe(false);
    expect(CreateManualShoppingItemSchema.safeParse({ name: '', anchorDate: '2026-12-28' }).success).toBe(false);
  });

  it('should accept partial manual updates including checked', () => {
    expect(UpdateManualShoppingItemSchema.safeParse({}).success).toBe(true);
    expect(
      UpdateManualShoppingItemSchema.safeParse({ name: 'Oat milk', quantity: 2, unit: 'ml', aisle: 'dairy' }).success
    ).toBe(true);
    expect(UpdateManualShoppingItemSchema.safeParse({ checked: true }).success).toBe(true);
    expect(UpdateManualShoppingItemSchema.safeParse({ unit: 'l' }).success).toBe(false);
    expect(UpdateManualShoppingItemSchema.safeParse({ quantity: 0 }).success).toBe(false);
  });

  it('should validate the check toggle payload', () => {
    expect(UpdateShoppingItemCheckSchema.parse({ checked: true }).checked).toBe(true);
    expect(UpdateShoppingItemCheckSchema.safeParse({}).success).toBe(false);
    expect(UpdateShoppingItemCheckSchema.safeParse({ checked: 'yes' }).success).toBe(false);
  });
});

describe('pantry staple contracts', () => {
  const stapleRow = {
    id: '550e8400-e29b-41d4-a716-446655440004',
    householdId: HOUSEHOLD_ID,
    name: 'Olive oil',
    aisle: 'spices',
    defaultQuantity: 1,
    defaultUnit: 'ml',
    lastBoughtAt: null,
    isLow: true,
    isOnList: true,
    onListQuantity: 2,
    onListUnit: 'ml',
  };

  it('should validate a pantry staple with list state and default quantity fields', () => {
    expect(PantryStapleSchema.parse(stapleRow).onListQuantity).toBe(2);
    expect(PantryStapleSchema.parse(stapleRow).onListUnit).toBe('ml');
    expect(
      PantryStapleSchema.safeParse({ ...stapleRow, isOnList: false, onListQuantity: null, onListUnit: null }).success
    ).toBe(true);
    expect(PantryStapleSchema.safeParse({ ...stapleRow, lastBoughtAt: '2026-12-01T08:00:00.000Z' }).success).toBe(true);
  });

  it('should reject staples missing list state or carrying display-only units', () => {
    const withoutListState = { ...stapleRow } as Record<string, unknown>;
    delete withoutListState['isOnList'];
    expect(PantryStapleSchema.safeParse(withoutListState).success).toBe(false);
    expect(PantryStapleSchema.safeParse({ ...stapleRow, defaultUnit: 'kg' }).success).toBe(false);
    expect(PantryStapleSchema.safeParse({ ...stapleRow, defaultQuantity: 0 }).success).toBe(false);
  });

  it('should default create fields and reject unknown aisles', () => {
    const parsed = CreatePantryStapleSchema.parse({ name: 'Sea salt' });

    expect(parsed).toEqual({ name: 'Sea salt', aisle: 'spices', defaultQuantity: 1, defaultUnit: 'pcs' });
    expect(CreatePantryStapleSchema.safeParse({ name: 'Salt', aisle: 'deli' }).success).toBe(false);
    expect(CreatePantryStapleSchema.safeParse({ name: '' }).success).toBe(false);
    expect(CreatePantryStapleSchema.safeParse({ name: 'Salt', defaultQuantity: 0 }).success).toBe(false);
  });

  it('should accept partial staple updates including clearing the product link', () => {
    expect(UpdatePantryStapleSchema.safeParse({}).success).toBe(true);
    expect(UpdatePantryStapleSchema.safeParse({ defaultQuantity: 2, defaultUnit: 'ml' }).success).toBe(true);
    expect(UpdatePantryStapleSchema.safeParse({ productId: '550e8400-e29b-41d4-a716-446655440005' }).success).toBe(
      true
    );
    expect(UpdatePantryStapleSchema.safeParse({ productId: null }).success).toBe(true);
    expect(UpdatePantryStapleSchema.safeParse({ name: '' }).success).toBe(false);
    expect(UpdatePantryStapleSchema.safeParse({ defaultUnit: 'l' }).success).toBe(false);
  });

  it('should validate the add-to-list anchor payload', () => {
    expect(AddPantryToShoppingListSchema.parse({ anchorDate: '2026-12-28' }).anchorDate).toBe('2026-12-28');
    expect(AddPantryToShoppingListSchema.safeParse({}).success).toBe(false);
    expect(AddPantryToShoppingListSchema.safeParse({ anchorDate: '28-12-2026' }).success).toBe(false);
  });
});

describe('PantryStaplesQuerySchema', () => {
  it('should accept a valid anchorDate and strip unknown fields', () => {
    const parsed = PantryStaplesQuerySchema.parse({ anchorDate: '2026-12-28', dates: '2026-12-30' });

    expect(parsed).toEqual({ anchorDate: '2026-12-28' });
  });

  it('should require anchorDate and reject malformed or non-string values', () => {
    expect(PantryStaplesQuerySchema.safeParse({}).success).toBe(false);
    expect(PantryStaplesQuerySchema.safeParse({ anchorDate: '' }).success).toBe(false);
    expect(PantryStaplesQuerySchema.safeParse({ anchorDate: '28-12-2026' }).success).toBe(false);
    expect(PantryStaplesQuerySchema.safeParse({ anchorDate: '2026-12-28T00:00:00Z' }).success).toBe(false);
    expect(PantryStaplesQuerySchema.safeParse({ anchorDate: 20261228 }).success).toBe(false);
  });
});
