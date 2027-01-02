import type { ShoppingListItem } from '@kajet/shared-contracts';

import { resolveQuickBarEditTarget } from './shopping-list-edit-target';

const GROUP_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MEMBER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SIBLING_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function makeGroup(): ShoppingListItem {
  return {
    id: GROUP_ID,
    householdId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    aggregationKey: null,
    name: 'Black olives',
    quantity: 3,
    unit: 'g',
    aisle: 'other',
    checked: false,
    isManual: false,
    memberIds: [],
    pantryStapleId: null,
    sources: [
      { kind: 'recipe', label: 'Greek Salad with Feta', quantity: 50, unit: 'g' },
      { kind: 'manual', label: 'black olives', quantity: 3, unit: 'g', shoppingListItemId: MEMBER_ID },
      { kind: 'manual', label: 'black olives', quantity: 2, unit: 'g', shoppingListItemId: SIBLING_ID },
    ],
  };
}

describe('resolveQuickBarEditTarget', () => {
  it('should project a manual base row onto the quick bar shape', () => {
    const base: ShoppingListItem = { ...makeGroup(), id: MEMBER_ID, isManual: true, sources: [] };

    expect(resolveQuickBarEditTarget([base], MEMBER_ID)).toEqual({
      id: MEMBER_ID,
      name: 'Black olives',
      quantity: 3,
      unit: 'g',
      aisle: 'other',
    });
  });

  it('should re-broadcast a sibling member source as an editable item of its group', () => {
    const target = resolveQuickBarEditTarget([makeGroup()], SIBLING_ID);

    expect(target).toEqual({
      id: SIBLING_ID,
      name: 'black olives',
      quantity: 2,
      unit: 'g',
      aisle: 'other',
    });
  });

  it('should return null for unknown ids and an empty selection', () => {
    expect(resolveQuickBarEditTarget([makeGroup()], null)).toBeNull();
    expect(resolveQuickBarEditTarget([makeGroup()], 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')).toBeNull();
  });
});
