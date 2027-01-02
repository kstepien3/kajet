import type { ShoppingListItemRecord, ShoppingRecipeSource, ShoppingSourceEntryRecord } from './shopping-list.mapper';

export const USER_ID = '550e8400-e29b-41d4-a716-446655440001';
export const HOUSEHOLD_ID = '550e8400-e29b-41d4-a716-446655440050';
export const RECIPE_ID = '550e8400-e29b-41d4-a716-446655440010';
export const OATS_ITEM_ID = '550e8400-e29b-41d4-a716-446655440060';
export const MILK_ITEM_ID = '550e8400-e29b-41d4-a716-446655440061';
export const MANUAL_ITEM_ID = '550e8400-e29b-41d4-a716-446655440062';
export const MANUAL_ITEM_ID_2 = '550e8400-e29b-41d4-a716-446655440066';
export const MANUAL_ITEM_ID_3 = '550e8400-e29b-41d4-a716-446655440067';
export const PANTRY_STAPLE_ID = '550e8400-e29b-41d4-a716-446655440063';

export const ANCHOR_DATE = '2027-01-04';
export const ANCHOR_DAY = new Date('2027-01-04T00:00:00.000Z');
export const FIXED_NOW = new Date('2027-01-03T09:00:00.000Z');

export const OATS_INGREDIENT = {
  id: 'ing-oats',
  customName: 'Rolled oats',
  quantity: 100,
  unit: 'g',
  aisle: 'dry_goods',
  isStaple: false,
};

export const MILK_INGREDIENT = {
  id: 'ing-milk',
  customName: 'Milk',
  quantity: 200,
  unit: 'ml',
  aisle: 'dairy',
  isStaple: false,
};

export function makeEntry(overrides?: Partial<ShoppingSourceEntryRecord>): ShoppingSourceEntryRecord {
  return {
    id: '550e8400-e29b-41d4-a716-446655440070',
    userId: USER_ID,
    planDate: ANCHOR_DAY,
    cookPortions: 1,
    eatingOut: false,
    customLabel: null,
    quickMacros: null,
    components: null,
    recipeId: RECIPE_ID,
    ...overrides,
  };
}

export function makeOatsRecipe(overrides?: Partial<ShoppingRecipeSource>): ShoppingRecipeSource {
  return {
    id: RECIPE_ID,
    title: 'Overnight Oats',
    baseServings: 2,
    unitConversions: { gramsPerPortion: 250 },
    ingredients: [OATS_INGREDIENT, MILK_INGREDIENT],
    ...overrides,
  };
}

export function makeItemRow(overrides?: Partial<ShoppingListItemRecord>): ShoppingListItemRecord {
  return {
    id: OATS_ITEM_ID,
    householdId: HOUSEHOLD_ID,
    productId: null,
    pantryStapleId: null,
    aggregationKey: 'name:rolled oats|g',
    name: 'Rolled oats',
    quantity: 50,
    unit: 'g',
    aisle: 'dry_goods',
    checked: false,
    isManual: false,
    memberIds: [USER_ID],
    planWeekStart: ANCHOR_DAY,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
    ...overrides,
  };
}

export function makeManualRow(overrides?: Partial<ShoppingListItemRecord>): ShoppingListItemRecord {
  return makeItemRow({
    id: MANUAL_ITEM_ID,
    aggregationKey: null,
    name: 'Sourdough bread',
    quantity: 1,
    unit: 'pcs',
    aisle: 'bakery',
    isManual: true,
    memberIds: [],
    ...overrides,
  });
}
