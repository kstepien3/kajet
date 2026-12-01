import { z } from 'zod';
import { IngredientUnitSchema, SupermarketAisleSchema } from './units';

export const ShoppingListItemSchema = z.object({
  id: z.string().uuid(),
  householdId: z.string().uuid(),
  aggregationKey: z.string().trim().min(1).nullable(),
  name: z.string().trim().min(1).max(160),
  quantity: z.number().positive(),
  unit: IngredientUnitSchema,
  aisle: SupermarketAisleSchema,
  checked: z.boolean(),
  isManual: z.boolean(),
  memberIds: z.array(z.string().uuid()),
});
export type ShoppingListItem = z.infer<typeof ShoppingListItemSchema>;

export const CreateManualShoppingItemSchema = z.object({
  name: z.string().trim().min(1).max(160),
  quantity: z.number().positive().default(1),
  unit: IngredientUnitSchema.default('pcs'),
  aisle: SupermarketAisleSchema.default('other'),
});
export type CreateManualShoppingItemInput = z.infer<
  typeof CreateManualShoppingItemSchema
>;

export const PantryStapleSchema = z.object({
  id: z.string().uuid(),
  householdId: z.string().uuid(),
  name: z.string().trim().min(1).max(160),
  aisle: SupermarketAisleSchema,
  lastBoughtAt: z.string().datetime().nullable(),
  isLow: z.boolean(),
});
export type PantryStaple = z.infer<typeof PantryStapleSchema>;
