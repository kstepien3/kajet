import { z } from 'zod';

import { MacroProfileSchema, ProductSourceSchema } from './nutrition';
import { IngredientUnitSchema, SupermarketAisleSchema } from './units';

/** Read-only view of a Member-owned `Product` for product pickers. */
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

/** Create payload for a personal `Product`; `source` and `ownerUserId` are server-assigned. */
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
