import { z } from 'zod';

import { DateStringSchema } from './meal-plan';
import { IngredientUnitSchema, SupermarketAisleSchema } from './units';

const ShoppingDatesInputSchema = z.union([z.string(), z.array(z.string())]).optional();

function splitDateTokens(input: string | string[] | undefined): string[] {
  if (input === undefined) return [];
  const values = Array.isArray(input) ? input : [input];
  return values
    .flatMap(value => value.split(','))
    .map(token => token.trim())
    .filter(token => token.length > 0);
}

function uniqueSortedDates(dates: readonly string[]): string[] {
  return Array.from(new Set(dates)).sort();
}

function defaultRollingDates(anchorDate: string): string[] {
  const anchor = new Date(`${anchorDate}T00:00:00Z`);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(anchor);
    date.setUTCDate(date.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
}

export const ShoppingListQuerySchema = z
  .object({
    anchorDate: DateStringSchema,
    dates: ShoppingDatesInputSchema.transform(splitDateTokens).pipe(z.array(DateStringSchema)),
  })
  .transform(({ anchorDate, dates }) => ({
    anchorDate,
    dates: dates.length > 0 ? uniqueSortedDates(dates) : defaultRollingDates(anchorDate),
  }));
export type ShoppingListQuery = z.infer<typeof ShoppingListQuerySchema>;

export const ShoppingItemSourceKindSchema = z.enum(['recipe', 'compound', 'manual', 'pantry']);
export type ShoppingItemSourceKind = z.infer<typeof ShoppingItemSourceKindSchema>;

export const ShoppingItemSourceSchema = z.object({
  kind: ShoppingItemSourceKindSchema,
  label: z.string().trim().min(1).max(180),
  quantity: z.number().positive(),
  unit: IngredientUnitSchema,
  planDate: DateStringSchema.optional(),
  mealPlanEntryId: z.string().uuid().optional(),
  shoppingListItemId: z.string().uuid().optional(),
});
export type ShoppingItemSource = z.infer<typeof ShoppingItemSourceSchema>;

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
  pantryStapleId: z.string().uuid().nullable(),
  sources: z.array(ShoppingItemSourceSchema),
});
export type ShoppingListItem = z.infer<typeof ShoppingListItemSchema>;

export const ShoppingListResponseSchema = z.object({
  anchorDate: DateStringSchema,
  dates: z.array(DateStringSchema),
  plannedMealsCount: z.number().int().min(0),
  dayMealCounts: z.record(z.string(), z.number().int().min(0)),
  toBuyCount: z.number().int().min(0),
  items: z.array(ShoppingListItemSchema),
});
export type ShoppingListResponse = z.infer<typeof ShoppingListResponseSchema>;

export const CreateManualShoppingItemSchema = z.object({
  anchorDate: DateStringSchema,
  name: z.string().trim().min(1).max(160),
  quantity: z.number().positive().default(1),
  unit: IngredientUnitSchema.default('pcs'),
  aisle: SupermarketAisleSchema.default('other'),
});
export type CreateManualShoppingItemInput = z.infer<typeof CreateManualShoppingItemSchema>;

export const UpdateManualShoppingItemSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  quantity: z.number().positive().optional(),
  unit: IngredientUnitSchema.optional(),
  aisle: SupermarketAisleSchema.optional(),
  checked: z.boolean().optional(),
});
export type UpdateManualShoppingItemInput = z.infer<typeof UpdateManualShoppingItemSchema>;

export const UpdateShoppingItemCheckSchema = z.object({
  checked: z.boolean(),
});
export type UpdateShoppingItemCheckInput = z.infer<typeof UpdateShoppingItemCheckSchema>;

export const PantryStapleSchema = z.object({
  id: z.string().uuid(),
  householdId: z.string().uuid(),
  name: z.string().trim().min(1).max(160),
  aisle: SupermarketAisleSchema,
  defaultQuantity: z.number().positive(),
  defaultUnit: IngredientUnitSchema,
  lastBoughtAt: z.string().datetime().nullable(),
  isLow: z.boolean(),
  isOnList: z.boolean(),
  onListQuantity: z.number().positive().nullable(),
  onListUnit: IngredientUnitSchema.nullable(),
});
export type PantryStaple = z.infer<typeof PantryStapleSchema>;

export const CreatePantryStapleSchema = z.object({
  name: z.string().trim().min(1).max(160),
  productId: z.string().uuid().optional(),
  aisle: SupermarketAisleSchema.default('spices'),
  defaultQuantity: z.number().positive().default(1),
  defaultUnit: IngredientUnitSchema.default('pcs'),
});
export type CreatePantryStapleInput = z.infer<typeof CreatePantryStapleSchema>;

export const UpdatePantryStapleSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  productId: z.string().uuid().nullable().optional(),
  aisle: SupermarketAisleSchema.optional(),
  defaultQuantity: z.number().positive().optional(),
  defaultUnit: IngredientUnitSchema.optional(),
});
export type UpdatePantryStapleInput = z.infer<typeof UpdatePantryStapleSchema>;

export const AddPantryToShoppingListSchema = z.object({
  anchorDate: DateStringSchema,
});
export type AddPantryToShoppingListInput = z.infer<typeof AddPantryToShoppingListSchema>;

export const PantryStaplesQuerySchema = z.object({
  anchorDate: DateStringSchema,
});
export type PantryStaplesQuery = z.infer<typeof PantryStaplesQuerySchema>;
