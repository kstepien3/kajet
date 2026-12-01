import { z } from 'zod';
import { MacroProfileSchema } from './nutrition';
import { EatUnitSchema, HalfStepPositiveNumberSchema } from './units';

export const MealSlotSchema = z.enum([
  'breakfast',
  'lunch_dinner',
  'supper',
  'snack_other',
]);
export type MealSlot = z.infer<typeof MealSlotSchema>;

export const CompoundMealComponentSchema = z
  .object({
    id: z.string().trim().min(1),
    recipeId: z.string().uuid().optional(),
    productId: z.string().uuid().optional(),
    label: z.string().trim().min(1).max(160),
    eatGrams: z.number().positive(),
    macrosPer100g: MacroProfileSchema.optional(),
  })
  .refine((c) => Boolean(c.recipeId || c.productId || c.macrosPer100g), {
    message:
      'Compound meal component requires recipeId, productId, or macrosPer100g',
  });
export type CompoundMealComponent = z.infer<typeof CompoundMealComponentSchema>;

export const CreateMealPlanEntrySchema = z
  .object({
    planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD'),
    slot: MealSlotSchema,
    recipeId: z.string().uuid().optional(),
    cookPortions: HalfStepPositiveNumberSchema.default(1),
    eatPortions: z.number().positive().default(1),
    eatUnit: EatUnitSchema.default('portion'),
    eatingOut: z.boolean().default(false),
    quickKcalLabel: z.string().trim().min(1).max(160).optional(),
    quickMacros: MacroProfileSchema.optional(),
    saveQuickAsProduct: z.boolean().default(false),
    components: z.array(CompoundMealComponentSchema).optional(),
  })
  .refine(
    (entry) =>
      Boolean(
        entry.recipeId ||
          (entry.components && entry.components.length > 0) ||
          entry.quickMacros,
      ),
    {
      message:
        'MealPlanEntry requires recipeId, compound components, or quickMacros',
    },
  );
export type CreateMealPlanEntryInput = z.infer<
  typeof CreateMealPlanEntrySchema
>;
