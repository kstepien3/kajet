import { z } from 'zod';

import type { IngredientUnit, ShoppingListItem, SupermarketAisle } from '@kajet/shared-contracts';
import { CreateManualShoppingItemSchema } from '@kajet/shared-contracts';

/** Flat Signal Forms model shared by the manual-add form and the inline manual-item edit form. */
export interface ManualItemFormModel {
  name: string;
  quantity: number;
  unit: IngredientUnit;
  aisle: SupermarketAisle;
}

const ManualItemFieldsSchema = CreateManualShoppingItemSchema.omit({ anchorDate: true });

/**
 * `CreateManualShoppingItemSchema` without `anchorDate` (the store supplies it at submit),
 * fed the flat form model through `z.preprocess` so defaults never leak into the model type.
 */
export function createManualItemFormSchema(): z.ZodType<ManualItemFormModel, ManualItemFormModel> {
  return z.preprocess<unknown, typeof ManualItemFieldsSchema, ManualItemFormModel>(
    value => value,
    ManualItemFieldsSchema
  );
}

/** Seeds the edit form's model from an existing manual item's stored values. */
export function manualItemModelFromItem(item: ShoppingListItem): ManualItemFormModel {
  return { name: item.name, quantity: item.quantity, unit: item.unit, aisle: item.aisle };
}
