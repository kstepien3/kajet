import { z } from 'zod';

export const LanguageSchema = z.enum(['pl', 'en']);
export type Language = z.infer<typeof LanguageSchema>;

export const UnitSystemSchema = z.enum(['metric', 'imperial']);
export type UnitSystem = z.infer<typeof UnitSystemSchema>;

export const AppModeSchema = z.enum(['simple', 'macro']);
export type AppMode = z.infer<typeof AppModeSchema>;

export const EatUnitSchema = z.enum(['portion', 'piece', 'g', 'ml']);
export type EatUnit = z.infer<typeof EatUnitSchema>;

export const IngredientUnitSchema = z.enum([
  'g',
  'ml',
  'pcs',
  'tbsp',
  'tsp',
  'pinch',
]);
export type IngredientUnit = z.infer<typeof IngredientUnitSchema>;

export const SupermarketAisleSchema = z.enum([
  'produce',
  'dairy',
  'meat_fish',
  'bakery',
  'dry_goods',
  'frozen',
  'spices',
  'beverages',
  'household',
  'other',
]);
export type SupermarketAisle = z.infer<typeof SupermarketAisleSchema>;

export const HalfStepPositiveNumberSchema = z
  .number()
  .positive()
  .refine((val) => Math.abs(val * 2 - Math.round(val * 2)) < 1e-6, {
    message: 'Value must be in 0.5 increments',
  });
