import { z } from 'zod';

import { MacroProfileSchema } from './nutrition';
import { EatUnitSchema, HalfStepPositiveNumberSchema, SupermarketAisleSchema } from './units';

export const MealSlotSchema = z.enum(['breakfast', 'lunch_dinner', 'supper', 'snack_other']);
export type MealSlot = z.infer<typeof MealSlotSchema>;

/** Derived server-side from which entry shape is populated (ADR-0003 strict XOR). */
export const MealPlanEntryKindSchema = z.enum(['recipe', 'compound', 'quick']);
export type MealPlanEntryKind = z.infer<typeof MealPlanEntryKindSchema>;

export const DateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

export const CompoundMealComponentSchema = z
  .object({
    id: z.string().trim().min(1),
    recipeId: z.string().uuid().optional(),
    productId: z.string().uuid().optional(),
    label: z.string().trim().min(1).max(160),
    eatGrams: z.number().positive(),
    stepGrams: z.union([z.literal(25), z.literal(50)]).default(25),
    aisle: SupermarketAisleSchema.optional(),
    macrosPer100g: MacroProfileSchema.optional(),
  })
  .refine(c => Boolean(c.recipeId) || Boolean(c.productId) || Boolean(c.macrosPer100g), {
    message: 'Compound meal component requires recipeId, productId, or macrosPer100g',
  });
export type CompoundMealComponent = z.infer<typeof CompoundMealComponentSchema>;

export function mealPlanEntryShapeCount(entry: {
  recipeId?: string | null;
  components?: readonly unknown[] | null;
  quickMacros?: unknown;
}): number {
  let count = 0;
  if (entry.recipeId) count += 1;
  if (Array.isArray(entry.components) && entry.components.length > 0) count += 1;
  if (entry.quickMacros) count += 1;
  return count;
}

const MEAL_PLAN_ENTRY_SHAPE_XOR_MESSAGE = 'MealPlanEntry accepts at most one of recipeId, components, or quickMacros';

const MealPlanEntryFieldsSchema = z.object({
  planDate: DateStringSchema,
  slot: MealSlotSchema,
  recipeId: z.string().uuid().nullable().optional(),
  cookPortions: HalfStepPositiveNumberSchema.optional(),
  eatPortions: z.number().positive().optional(),
  eatUnit: EatUnitSchema.optional(),
  eatingOut: z.boolean().optional(),
  customLabel: z.string().trim().min(1).max(180).optional(),
  quickMacros: MacroProfileSchema.nullable().optional(),
  saveQuickAsProduct: z.boolean().optional(),
  components: z.array(CompoundMealComponentSchema).nullable().optional(),
});

export const CreateMealPlanEntrySchema = MealPlanEntryFieldsSchema.extend({
  cookPortions: HalfStepPositiveNumberSchema.default(1),
  eatPortions: z.number().positive().default(1),
  eatUnit: EatUnitSchema.default('portion'),
  eatingOut: z.boolean().default(false),
  saveQuickAsProduct: z.boolean().default(false),
})
  .refine(entry => mealPlanEntryShapeCount(entry) <= 1, {
    message: MEAL_PLAN_ENTRY_SHAPE_XOR_MESSAGE,
  })
  .refine(entry => mealPlanEntryShapeCount(entry) >= 1 || Boolean(entry.customLabel), {
    message: 'MealPlanEntry requires recipeId, components, quickMacros, or customLabel (deleted-recipe history)',
  });
export type CreateMealPlanEntryInput = z.infer<typeof CreateMealPlanEntrySchema>;

export const UpdateMealPlanEntrySchema = MealPlanEntryFieldsSchema.partial()
  .extend({
    /**
     * Nullable-optional so a Compound Meal -> Recipe swap can clear the label
     * alongside `components: null` (`{ recipeId, components: null, customLabel: null }`)
     * while the ADR-0003 strict entry-shape XOR stays intact.
     */
    customLabel: MealPlanEntryFieldsSchema.shape.customLabel.nullable(),
  })
  .refine(entry => mealPlanEntryShapeCount(entry) <= 1, {
    message: MEAL_PLAN_ENTRY_SHAPE_XOR_MESSAGE,
  });
export type UpdateMealPlanEntryInput = z.infer<typeof UpdateMealPlanEntrySchema>;

export const MealPlanEntryResponseSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  householdId: z.string().uuid().nullable(),
  planDate: DateStringSchema,
  slot: MealSlotSchema,
  recipeId: z.string().uuid().nullable(),
  entryKind: MealPlanEntryKindSchema,
  cookPortions: HalfStepPositiveNumberSchema,
  eatPortions: z.number().positive(),
  eatUnit: EatUnitSchema,
  eatingOut: z.boolean(),
  customLabel: z.string().nullable(),
  quickMacros: MacroProfileSchema.nullable(),
  components: z.array(CompoundMealComponentSchema).nullable(),
  /** Personal macros scaled by `eatPortions`/`eatUnit`; `null` when macros are unavailable. */
  computedMacros: MacroProfileSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type MealPlanEntryResponse = z.infer<typeof MealPlanEntryResponseSchema>;

export const MealPlanWeekQuerySchema = z.object({
  weekStart: DateStringSchema,
});
export type MealPlanWeekQuery = z.infer<typeof MealPlanWeekQuerySchema>;

export const RepeatDayModeSchema = z.enum(['replace', 'append']);
export type RepeatDayMode = z.infer<typeof RepeatDayModeSchema>;

export const RepeatDaySchema = z.object({
  sourceDate: DateStringSchema,
  targetDate: DateStringSchema,
  mode: RepeatDayModeSchema,
});
export type RepeatDayInput = z.infer<typeof RepeatDaySchema>;
