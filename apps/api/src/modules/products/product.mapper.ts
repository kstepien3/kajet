import type {
  IngredientUnit as ContractIngredientUnit,
  ProductResponse,
  SupermarketAisle as ContractSupermarketAisle,
} from '@kajet/shared-contracts';

import { IngredientUnit, Prisma, SupermarketAisle } from '../../generated/prisma/client';

export const CONTRACT_TO_INGREDIENT_UNIT: Record<ContractIngredientUnit, IngredientUnit> = IngredientUnit;

export const CONTRACT_TO_SUPERMARKET_AISLE: Record<ContractSupermarketAisle, SupermarketAisle> = SupermarketAisle;

export const PRODUCT_SELECT = {
  id: true,
  name: true,
  brand: true,
  aisle: true,
  source: true,
  defaultUnit: true,
  gramsPerPiece: true,
  kcalPer100: true,
  proteinPer100: true,
  carbsPer100: true,
  fatPer100: true,
} satisfies Prisma.ProductSelect;

export type ProductRecord = Prisma.ProductGetPayload<{ select: typeof PRODUCT_SELECT }>;

/**
 * Maps a persisted Prisma `Product` record to the contract response, folding the
 * flat per-100g columns into the shared `macrosPer100g` profile so a picked Product
 * pre-fills a Compound Meal component without field renaming.
 */
export function mapProductToResponse(record: ProductRecord): ProductResponse {
  return {
    id: record.id,
    name: record.name,
    brand: record.brand,
    aisle: record.aisle,
    source: record.source,
    defaultUnit: record.defaultUnit,
    gramsPerPiece: record.gramsPerPiece,
    macrosPer100g: {
      kcal: record.kcalPer100,
      proteinG: record.proteinPer100,
      carbsG: record.carbsPer100,
      fatG: record.fatPer100,
    },
  };
}
