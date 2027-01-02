import type { ShoppingListItem } from '@kajet/shared-contracts';

import { buildShoppingListShareText } from './shopping-list-share';

const AISLES = ['produce', 'dairy', 'bakery', 'dry_goods', 'spices', 'frozen', 'other'] as const;

function makeItem(overrides: Partial<ShoppingListItem> = {}): ShoppingListItem {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    householdId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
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

const labels = {
  aisleLabel: (aisle: string) => aisle.toUpperCase(),
  formatQuantity: (quantity: number, unit: string) => `${quantity} ${unit}`,
};

describe('buildShoppingListShareText', () => {
  it('should render only unchecked items as dash bullets grouped by aisle in the given order', () => {
    const text = buildShoppingListShareText(
      [
        makeItem({ name: 'Milk', aisle: 'dairy' }),
        makeItem({ id: '11111111-1111-4111-8111-111111111111', name: 'Bread', aisle: 'bakery', unit: 'pcs' }),
        makeItem({
          id: '22222222-2222-4222-8222-222222222222',
          name: 'Checked Milk',
          aisle: 'dairy',
          checked: true,
        }),
        makeItem({ id: '33333333-3333-4333-8333-333333333333', name: 'Tomatoes', aisle: 'produce' }),
      ],
      AISLES,
      labels
    );

    expect(text).toBe(['PRODUCE\n- Tomatoes — 2 ml', 'DAIRY\n- Milk — 2 ml', 'BAKERY\n- Bread — 2 pcs'].join('\n\n'));
  });

  it('should include checked items when includeChecked is set', () => {
    const text = buildShoppingListShareText(
      [makeItem({ name: 'Milk', aisle: 'dairy' }), makeItem({ name: 'Checked Milk', aisle: 'dairy', checked: true })],
      AISLES,
      labels,
      true
    );

    expect(text).toBe('DAIRY\n- Milk — 2 ml\n- Checked Milk — 2 ml');
  });

  it('should return an empty string when every item is checked', () => {
    const text = buildShoppingListShareText([makeItem({ checked: true })], AISLES, labels);
    expect(text).toBe('');
  });
});
