import { z } from 'zod';

import { CreateManualShoppingItemSchema } from '@kajet/shared-contracts';

import type { ManualItemFields } from '../store/shopping-list.store.types';
import type { QuickBarEditTarget } from './shopping-list-edit-target';

const ManualItemFieldsSchema = CreateManualShoppingItemSchema.omit({ anchorDate: true });

/**
 * `CreateManualShoppingItemSchema` without `anchorDate`, passed through `z.preprocess`
 * so schema defaults never widen the Signal Forms model type.
 */
export function createManualItemFormSchema(): z.ZodType<ManualItemFields, ManualItemFields> {
  return z.preprocess<unknown, typeof ManualItemFieldsSchema, ManualItemFields>(value => value, ManualItemFieldsSchema);
}

/** Seeds the edit form's model from an existing manual item's stored values. */
export function manualItemModelFromItem(item: QuickBarEditTarget): ManualItemFields {
  return { name: item.name, quantity: item.quantity, unit: item.unit, aisle: item.aisle };
}
