import { z } from 'zod';

import type { ShoppingListItem } from '@kajet/shared-contracts';
import { CreateManualShoppingItemSchema } from '@kajet/shared-contracts';

import type { ManualItemFields } from '../store/shopping-list.store.types';

/** Flat Signal Forms model shared by the manual-add form and the inline manual-item edit form. */
export type ManualItemFormModel = ManualItemFields;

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
