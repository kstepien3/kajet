import type {
  IngredientUnit as ContractIngredientUnit,
  SupermarketAisle as ContractSupermarketAisle,
  ShoppingListItem,
} from '@kajet/shared-contracts';
import { IngredientUnitSchema, SupermarketAisleSchema } from '@kajet/shared-contracts';

import { IngredientUnit, Prisma, SupermarketAisle } from '../../generated/prisma/client';

export const SHOPPING_LIST_ITEM_SELECT = {
  id: true,
  householdId: true,
  productId: true,
  pantryStapleId: true,
  aggregationKey: true,
  name: true,
  quantity: true,
  unit: true,
  aisle: true,
  checked: true,
  isManual: true,
  memberIds: true,
  planWeekStart: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ShoppingListItemSelect;

export type ShoppingListItemRecord = Prisma.ShoppingListItemGetPayload<{ select: typeof SHOPPING_LIST_ITEM_SELECT }>;

/** The Meal Plan Entry fields Shopping List aggregation needs; recipes load in batch. */
export const SHOPPING_ENTRY_SELECT = {
  id: true,
  userId: true,
  planDate: true,
  cookPortions: true,
  eatingOut: true,
  customLabel: true,
  quickMacros: true,
  components: true,
  recipeId: true,
} satisfies Prisma.MealPlanEntrySelect;

export type ShoppingSourceEntryRecord = Prisma.MealPlanEntryGetPayload<{ select: typeof SHOPPING_ENTRY_SELECT }>;

/** The recipe fields aggregation expands ingredients and Compound Meal components from. */
export const SHOPPING_RECIPE_SELECT = {
  id: true,
  title: true,
  baseServings: true,
  unitConversions: true,
  ingredients: true,
} satisfies Prisma.RecipeSelect;

export type ShoppingRecipeSource = Prisma.RecipeGetPayload<{ select: typeof SHOPPING_RECIPE_SELECT }>;

/** The single 404 message for missing or foreign Shopping List items. */
export const SHOPPING_LIST_ITEM_NOT_FOUND_MESSAGE = 'Shopping list item not found';

export const INGREDIENT_UNIT_TO_CONTRACT: Record<IngredientUnit, ContractIngredientUnit> = IngredientUnitSchema.enum;

export const SUPERMARKET_AISLE_TO_CONTRACT: Record<SupermarketAisle, ContractSupermarketAisle> =
  SupermarketAisleSchema.enum;

/** Supermarket aisle presentation order, following the enum declaration order. */
export const AISLE_ORDER: ReadonlyMap<SupermarketAisle, number> = new Map(
  Object.values(SupermarketAisle).map((aisle, index) => [aisle, index])
);

/** Maps a persisted row to its response; manual rows carry their own deletable source. */
export function mapShoppingListItemToResponse(record: ShoppingListItemRecord): ShoppingListItem {
  return {
    id: record.id,
    householdId: record.householdId,
    aggregationKey: record.aggregationKey,
    name: record.name,
    quantity: record.quantity,
    unit: INGREDIENT_UNIT_TO_CONTRACT[record.unit],
    aisle: SUPERMARKET_AISLE_TO_CONTRACT[record.aisle],
    checked: record.checked,
    isManual: record.isManual,
    memberIds: record.memberIds,
    pantryStapleId: record.pantryStapleId,
    sources: record.isManual
      ? [
          {
            kind: record.pantryStapleId ? 'pantry' : 'manual',
            label: record.name,
            quantity: record.quantity,
            unit: INGREDIENT_UNIT_TO_CONTRACT[record.unit],
            shoppingListItemId: record.id,
          },
        ]
      : [],
  };
}
