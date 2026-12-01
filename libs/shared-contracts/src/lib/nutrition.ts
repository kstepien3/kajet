import { z } from 'zod';

export const MacroProfileSchema = z.object({
  kcal: z.number().nonnegative(),
  proteinG: z.number().nonnegative(),
  carbsG: z.number().nonnegative(),
  fatG: z.number().nonnegative(),
});
export type MacroProfile = z.infer<typeof MacroProfileSchema>;

export const DailyNutritionGoalsSchema = MacroProfileSchema;
export type DailyNutritionGoals = z.infer<typeof DailyNutritionGoalsSchema>;

export const UnitConversionsSchema = z.object({
  yieldLabel: z.string().trim().min(1).max(120).optional(),
  gramsPerPortion: z.number().positive().optional(),
  gramsPerPiece: z.number().positive().optional(),
  mlPerPortion: z.number().positive().optional(),
  piecesPerPortion: z.number().positive().optional(),
});
export type UnitConversions = z.infer<typeof UnitConversionsSchema>;

export const ProductSourceSchema = z.enum([
  'open_food_facts',
  'usda',
  'personal',
  'household',
]);
export type ProductSource = z.infer<typeof ProductSourceSchema>;
