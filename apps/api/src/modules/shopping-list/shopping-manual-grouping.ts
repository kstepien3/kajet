import { normalizeCompatibleShoppingUnit, roundTo, stapleIdentitiesMatch } from '@kajet/nutrition-engine';
import type { ShoppingItemSource, ShoppingListItem } from '@kajet/shared-contracts';

import {
  INGREDIENT_UNIT_TO_CONTRACT,
  mapShoppingListItemToResponse,
  type ShoppingListItemRecord,
} from './shopping-list.mapper';

/** The provenance source entry a manual row contributes when merged into an item. */
export function manualRowToSource(row: ShoppingListItemRecord): ShoppingItemSource {
  return {
    kind: row.pantryStapleId ? 'pantry' : 'manual',
    label: row.name,
    quantity: row.quantity,
    unit: INGREDIENT_UNIT_TO_CONTRACT[row.unit],
    shoppingListItemId: row.id,
  };
}

/**
 * Groups leftover manual rows that share an identity, checked state, and normalized unit
 * into single expandable items; each member stays individually deletable through its
 * source's `shoppingListItemId`.
 */
export function groupManualRows(
  manualRows: readonly ShoppingListItemRecord[],
  mergedManualIds: ReadonlySet<string>
): ShoppingListItem[] {
  const groups: ShoppingListItemRecord[][] = [];
  for (const row of manualRows) {
    if (mergedManualIds.has(row.id)) continue;
    const group = groups.find(candidate => manualRowsGroupTogether(candidate[0], row));
    if (group) group.push(row);
    else groups.push([row]);
  }
  return groups.map(group => (group.length === 1 ? mapShoppingListItemToResponse(group[0]) : mergeManualGroup(group)));
}

function manualRowsGroupTogether(a: ShoppingListItemRecord, b: ShoppingListItemRecord): boolean {
  if (a.checked !== b.checked) return false;
  return (
    stapleIdentitiesMatch(a, b) &&
    normalizeCompatibleShoppingUnit(a.quantity, a.unit).unit ===
      normalizeCompatibleShoppingUnit(b.quantity, b.unit).unit
  );
}

function mergeManualGroup(group: readonly ShoppingListItemRecord[]): ShoppingListItem {
  const base = group[0];
  const quantity = group.reduce(
    (total, row) => total + normalizeCompatibleShoppingUnit(row.quantity, row.unit).quantity,
    0
  );
  return {
    ...mapShoppingListItemToResponse(base),
    quantity: roundTo(quantity, 2),
    unit: normalizeCompatibleShoppingUnit(base.quantity, base.unit).unit,
    sources: group.map(manualRowToSource),
  };
}
