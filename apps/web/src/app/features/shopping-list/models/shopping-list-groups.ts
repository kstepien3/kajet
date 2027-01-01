import type { ShoppingListItem, SupermarketAisle } from '@kajet/shared-contracts';

/** One aisle of the Shopping List with its rows, in supermarket walk order. */
export interface AisleGroup {
  readonly aisle: SupermarketAisle;
  readonly items: readonly ShoppingListItem[];
}

/**
 * Groups items by aisle in the canonical `SupermarketAisleSchema` order, sorts checked rows
 * to the bottom of each aisle, and drops empty aisles from the rendered list.
 */
export function groupItemsByAisle(
  items: readonly ShoppingListItem[],
  aisles: readonly SupermarketAisle[]
): readonly AisleGroup[] {
  return aisles.flatMap(aisle => {
    const group = items.filter(item => item.aisle === aisle);
    if (!group.length) return [];
    return [{ aisle, items: [...group].sort((a, b) => Number(a.checked) - Number(b.checked)) }];
  });
}
