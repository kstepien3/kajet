import type { ShoppingListItem } from '@kajet/shared-contracts';

import { createMockShoppingListItem } from '../testing/mock-shopping-list';
import { buildShareShoppingListText } from './shopping-list-share';

const ITEM_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function item(overrides: Partial<ShoppingListItem> = {}): ShoppingListItem {
  return createMockShoppingListItem({ id: ITEM_ID, ...overrides });
}

function options(includeChecked = false) {
  return {
    title: 'Shopping List',
    aisleLabels: { produce: 'Produce', dairy: 'Dairy', other: 'Other' },
    unitLabels: { g: 'g', ml: 'ml', pcs: 'pcs', kg: 'kg', l: 'l' },
    aisles: ['produce', 'dairy', 'other'] as const,
    includeChecked,
  };
}

describe('buildShareShoppingListText', () => {
  it('should render the title line, then one aisle block of name and quantity rows', () => {
    const text = buildShareShoppingListText(
      [
        item({ name: 'Milk', aisle: 'dairy', quantity: 2000, unit: 'ml' }),
        item({ name: 'Tomatoes', aisle: 'produce', quantity: 500, unit: 'g' }),
      ],
      options()
    );

    expect(text).toBe('Shopping List\n\nProduce\n- Tomatoes — 500 g\n\nDairy\n- Milk — 2 l');
  });

  it('should keep the canonical aisle order regardless of the input order', () => {
    const text = buildShareShoppingListText(
      [
        item({ name: 'Bread', aisle: 'other', quantity: 1, unit: 'pcs' }),
        item({ name: 'Apples', aisle: 'produce', quantity: 3, unit: 'pcs' }),
      ],
      options()
    );

    expect(text.indexOf('Produce')).toBeLessThan(text.indexOf('Other'));
  });

  it('should drop checked items unless includeChecked is set', () => {
    const items = [
      item({ name: 'Milk', aisle: 'dairy', checked: true }),
      item({ name: 'Eggs', aisle: 'dairy', checked: false }),
    ];

    const withoutChecked = buildShareShoppingListText(items, options());
    expect(withoutChecked).not.toContain('Milk');
    expect(withoutChecked).toContain('Eggs');

    const withChecked = buildShareShoppingListText(items, options(true));
    expect(withChecked).toContain('Milk');
    expect(withChecked).toContain('Eggs');
  });

  it('should render only the title when every item is checked and hidden', () => {
    const text = buildShareShoppingListText([item({ name: 'Milk', aisle: 'dairy', checked: true })], options());
    expect(text).toBe('Shopping List');
  });

  it('should omit aisles whose items are all filtered out', () => {
    const text = buildShareShoppingListText(
      [
        item({ name: 'Milk', aisle: 'dairy', checked: true }),
        item({ name: 'Bread', aisle: 'other', quantity: 1, unit: 'pcs' }),
      ],
      options()
    );

    expect(text).not.toContain('Dairy');
    expect(text).toContain('Other');
  });
});
