import type { IngredientUnit, PantryStaple } from '@kajet/shared-contracts';

import { Prisma } from '../../generated/prisma/client';
import { INGREDIENT_UNIT_TO_CONTRACT, SUPERMARKET_AISLE_TO_CONTRACT } from '../shopping-list/shopping-list.mapper';

export interface PantryOnListSummary {
  quantity: number;
  unit: IngredientUnit;
}

export const PANTRY_STAPLE_SELECT = {
  id: true,
  householdId: true,
  name: true,
  productId: true,
  aisle: true,
  defaultQuantity: true,
  defaultUnit: true,
  lastBoughtAt: true,
  isLow: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PantryStapleSelect;

export type PantryStapleRecord = Prisma.PantryStapleGetPayload<{ select: typeof PANTRY_STAPLE_SELECT }>;

/** Lean select for the unchecked Shopping List rows staple on-list detection and re-add matching inspect. */
export const OPEN_ITEM_SELECT = {
  id: true,
  pantryStapleId: true,
  productId: true,
  name: true,
  quantity: true,
  unit: true,
} satisfies Prisma.ShoppingListItemSelect;

export type OpenItemRecord = Prisma.ShoppingListItemGetPayload<{ select: typeof OPEN_ITEM_SELECT }>;

/** The single 404 message for missing or foreign Pantry Staples. */
export const PANTRY_STAPLE_NOT_FOUND_MESSAGE = 'Pantry staple not found';

/**
 * Maps a persisted Pantry Staple to its response. `onList` carries the summed quantity and unit
 * of the staple's unchecked Shopping List rows for the anchor date (null when not on the list).
 */
export function mapPantryStapleToResponse(
  record: PantryStapleRecord,
  onList: PantryOnListSummary | null
): PantryStaple {
  return {
    id: record.id,
    householdId: record.householdId,
    name: record.name,
    aisle: SUPERMARKET_AISLE_TO_CONTRACT[record.aisle],
    defaultQuantity: record.defaultQuantity,
    defaultUnit: INGREDIENT_UNIT_TO_CONTRACT[record.defaultUnit],
    lastBoughtAt: record.lastBoughtAt?.toISOString() ?? null,
    isLow: record.isLow,
    isOnList: onList !== null,
    onListQuantity: onList?.quantity ?? null,
    onListUnit: onList?.unit ?? null,
  };
}
