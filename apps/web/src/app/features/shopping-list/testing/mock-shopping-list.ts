import type { PantryStaple, ShoppingListItem, ShoppingListResponse } from '@kajet/shared-contracts';

const HOUSEHOLD_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

/** Local `YYYY-MM-DD` offset from today, matching the store's anchorDate format. */
export function localDate(daysFromToday: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** The default 7-day rolling selection starting at today. */
export function defaultShoppingSelection(): string[] {
  return Array.from({ length: 7 }, (_unused, index) => localDate(index));
}

export function createMockShoppingListItem(overrides: Partial<ShoppingListItem> = {}): ShoppingListItem {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    householdId: HOUSEHOLD_ID,
    aggregationKey: null,
    name: 'Milk',
    quantity: 2,
    unit: 'ml',
    aisle: 'dairy',
    checked: false,
    isManual: false,
    memberIds: [],
    pantryStapleId: null,
    sources: [],
    ...overrides,
  };
}

export function createMockShoppingListResponse(overrides: Partial<ShoppingListResponse> = {}): ShoppingListResponse {
  return {
    anchorDate: localDate(0),
    dates: [],
    plannedMealsCount: 0,
    dayMealCounts: {},
    toBuyCount: 0,
    items: [],
    ...overrides,
  };
}

export function createMockPantryStaple(overrides: Partial<PantryStaple> = {}): PantryStaple {
  return {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    householdId: HOUSEHOLD_ID,
    name: 'Olive oil',
    aisle: 'other',
    defaultQuantity: 1,
    defaultUnit: 'ml',
    lastBoughtAt: null,
    isLow: false,
    isOnList: false,
    onListQuantity: null,
    ...overrides,
  };
}
