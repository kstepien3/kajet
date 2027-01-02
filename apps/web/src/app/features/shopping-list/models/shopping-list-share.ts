import type { IngredientUnit, ShoppingListItem, SupermarketAisle } from '@kajet/shared-contracts';

export interface ShoppingListShareLabels {
  readonly aisleLabel: (aisle: SupermarketAisle) => string;
  readonly formatQuantity: (quantity: number, unit: IngredientUnit) => string;
}

/**
 * Builds the plain-text to-buy list for sharing: aisle sections in the given walk
 * order with one `- name — quantity` markdown line per row; unchecked items only
 * unless `includeChecked` is set.
 */
export function buildShoppingListShareText(
  items: readonly ShoppingListItem[],
  aisles: readonly SupermarketAisle[],
  labels: ShoppingListShareLabels,
  includeChecked = false
): string {
  const sections = aisles.flatMap(aisle => {
    const rows = items.filter(item => (includeChecked || !item.checked) && item.aisle === aisle);
    if (!rows.length) return [];
    const lines = rows.map(item => `- ${item.name} — ${labels.formatQuantity(item.quantity, item.unit)}`);
    return [`${labels.aisleLabel(aisle)}\n${lines.join('\n')}`];
  });
  return sections.join('\n\n');
}
