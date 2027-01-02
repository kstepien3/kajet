import type { IngredientUnit, ShoppingListItem, SupermarketAisle } from '@kajet/shared-contracts';

export interface ShoppingListShareLabels {
  readonly header: string;
  readonly aisleLabel: (aisle: SupermarketAisle) => string;
  readonly formatQuantity: (quantity: number, unit: IngredientUnit) => string;
}

/**
 * Builds the plain-text to-buy list for sharing: unchecked items only, aisle sections in
 * the given walk order, one `• name — quantity` line per row.
 */
export function buildShoppingListShareText(
  items: readonly ShoppingListItem[],
  aisles: readonly SupermarketAisle[],
  labels: ShoppingListShareLabels
): string {
  const sections = aisles.flatMap(aisle => {
    const rows = items.filter(item => !item.checked && item.aisle === aisle);
    if (!rows.length) return [];
    const lines = rows.map(item => `• ${item.name} — ${labels.formatQuantity(item.quantity, item.unit)}`);
    return [`${labels.aisleLabel(aisle)}\n${lines.join('\n')}`];
  });
  return [labels.header, ...sections].join('\n\n');
}
