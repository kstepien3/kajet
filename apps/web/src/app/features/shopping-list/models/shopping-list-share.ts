import { formatShoppingQuantity, type ShoppingQuantityLabels } from '@kajet/nutrition-engine';
import type { ShoppingListItem, SupermarketAisle } from '@kajet/shared-contracts';

import { groupItemsByAisle } from './shopping-list-groups';

/** Localized inputs the plain-text builder needs: title, aisle labels, and unit labels. */
export interface ShareShoppingListTextOptions {
  title: string;
  aisleLabels: Record<string, string>;
  unitLabels: ShoppingQuantityLabels;
  aisles: readonly SupermarketAisle[];
  includeChecked: boolean;
}

/**
 * Builds the clean localized aisle-grouped plain text for the Shopping List share/export:
 * a title line, then one block per non-empty aisle (canonical walk order) of
 * `- name — quantity` rows formatted with `formatShoppingQuantity`. Checked items are
 * dropped unless `includeChecked` is set, so empty aisles never appear.
 */
export function buildShareShoppingListText(
  items: readonly ShoppingListItem[],
  options: ShareShoppingListTextOptions
): string {
  const visible = options.includeChecked ? items : items.filter(item => !item.checked);
  const groups = groupItemsByAisle(visible, options.aisles);

  const blocks = groups.map(group => {
    const rows = group.items.map(
      item => `- ${item.name} — ${formatShoppingQuantity(item.quantity, item.unit, options.unitLabels)}`
    );
    return [options.aisleLabels[group.aisle], ...rows].join('\n');
  });

  if (!blocks.length) return options.title;
  return [options.title, ...blocks].join('\n\n');
}
