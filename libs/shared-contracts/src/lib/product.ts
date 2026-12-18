import { z } from 'zod';

import { MacroProfileSchema, ProductSourceSchema } from './nutrition';
import { IngredientUnitSchema, SupermarketAisleSchema } from './units';

/**
 * Read-only view of a `Product` for Member-owned product pickers (Slice 4B Compound
 * Meal builder). The flat per-100g columns are mapped onto the shared
 * `macrosPer100g` profile so a picked Product pre-fills a `CompoundMealComponent`
 * without field renaming. Write endpoints (Quick Kcal reuse, editing) land later.
 */
export const ProductResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  brand: z.string().nullable(),
  aisle: SupermarketAisleSchema,
  source: ProductSourceSchema,
  defaultUnit: IngredientUnitSchema,
  gramsPerPiece: z.number().nullable(),
  macrosPer100g: MacroProfileSchema,
});
export type ProductResponse = z.infer<typeof ProductResponseSchema>;
