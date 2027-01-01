import { z } from 'zod';

import type { PantryStaple } from '@kajet/shared-contracts';
import { CreatePantryStapleSchema } from '@kajet/shared-contracts';

import type { PantryStapleFields } from '../store/shopping-list.store.types';

const PantryStapleFieldsSchema = CreatePantryStapleSchema.omit({ productId: true });

/**
 * `CreatePantryStapleSchema` without the optional `productId`, passed through `z.preprocess`
 * so schema defaults never widen the Signal Forms model type. Both add and edit use this
 * required-field shape (the all-optional `UpdatePantryStapleSchema` would not validate).
 */
export function createPantryStapleFormSchema(): z.ZodType<PantryStapleFields, PantryStapleFields> {
  return z.preprocess<unknown, typeof PantryStapleFieldsSchema, PantryStapleFields>(
    value => value,
    PantryStapleFieldsSchema
  );
}

/** Seeds the edit form's model from an existing staple's stored values. */
export function pantryStapleModelFromStaple(staple: PantryStaple): PantryStapleFields {
  return {
    name: staple.name,
    aisle: staple.aisle,
    defaultQuantity: staple.defaultQuantity,
    defaultUnit: staple.defaultUnit,
  };
}
