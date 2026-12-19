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

/**
 * Create payload for a Member-owned personal `Product` (issue #54: Quick Kcal
 * reuse and Profile Saved Quick Products). `source` and ownership are pinned
 * server-side (`personal` + the authenticated caller), so neither is accepted
 * here; the flat per-100g macros mirror the `Product` columns.
 */
export const CreatePersonalProductSchema = z.object({
  name: z.string().trim().min(1).max(160),
  brand: z.string().trim().min(1).max(120).optional(),
  aisle: SupermarketAisleSchema.default('other'),
  defaultUnit: IngredientUnitSchema.default('g'),
  gramsPerPiece: z.number().positive().optional(),
  macrosPer100g: MacroProfileSchema,
});
export type CreatePersonalProductInput = z.infer<typeof CreatePersonalProductSchema>;

function optionalTrimmedString(
  maxLength: number
): z.ZodOptional<z.ZodPipe<z.ZodString, z.ZodTransform<string | undefined, string>>> {
  return z
    .string()
    .trim()
    .max(maxLength)
    .transform(value => (value.length > 0 ? value : undefined))
    .optional();
}

/** `GET /api/products` filter: case-insensitive substring match on the Product name. */
export const ProductQuerySchema = z.object({
  search: optionalTrimmedString(120),
});
export type ProductQuery = z.infer<typeof ProductQuerySchema>;
