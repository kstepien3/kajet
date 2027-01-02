import type { ShoppingListItem } from '@kajet/shared-contracts';

/** The slice of an item the quick bar needs while editing: identity plus editable fields. */
export type QuickBarEditTarget = Pick<ShoppingListItem, 'id' | 'name' | 'quantity' | 'unit' | 'aisle'>;

/**
 * Resolves the item the quick bar edits: a manual row itself when the id is a base row,
 * otherwise the merged group's source entry projected onto the group's aisle.
 */
export function resolveQuickBarEditTarget(
  items: readonly ShoppingListItem[],
  id: string | null
): QuickBarEditTarget | null {
  if (id === null) return null;
  const direct = items.find(item => item.id === id && item.isManual);
  if (direct) {
    const { id: itemId, name, quantity, unit, aisle } = direct;
    return { id: itemId, name, quantity, unit, aisle };
  }
  const group = items.find(item => item.sources.some(source => source.shoppingListItemId === id));
  const source = group?.sources.find(candidate => candidate.shoppingListItemId === id);
  if (!group || !source) return null;
  return { id, name: source.label, quantity: source.quantity, unit: source.unit, aisle: group.aisle };
}
