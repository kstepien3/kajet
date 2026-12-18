import { describe, expect, it } from 'vitest';

import { ProductResponseSchema } from './product';

const VALID_PRODUCT = {
  id: '550e8400-e29b-41d4-a716-446655440001',
  name: 'Greek Yogurt',
  brand: null,
  aisle: 'dairy',
  source: 'personal',
  defaultUnit: 'g',
  gramsPerPiece: null,
  macrosPer100g: { kcal: 59, proteinG: 10, carbsG: 3.6, fatG: 0.4 },
};

describe('ProductResponseSchema', () => {
  it('should parse a Member-owned personal product with per-100g macros', () => {
    const parsed = ProductResponseSchema.parse(VALID_PRODUCT);
    expect(parsed.macrosPer100g).toEqual({ kcal: 59, proteinG: 10, carbsG: 3.6, fatG: 0.4 });
    expect(parsed.source).toBe('personal');
  });

  it('should accept brand and grams-per-piece metadata when present', () => {
    const parsed = ProductResponseSchema.parse({
      ...VALID_PRODUCT,
      brand: 'Oak Farm',
      defaultUnit: 'pcs',
      gramsPerPiece: 45,
    });
    expect(parsed.gramsPerPiece).toBe(45);
  });

  it('should reject negative macros and unknown aisles', () => {
    expect(() =>
      ProductResponseSchema.parse({ ...VALID_PRODUCT, macrosPer100g: { kcal: -1, proteinG: 0, carbsG: 0, fatG: 0 } })
    ).toThrow();
    expect(() => ProductResponseSchema.parse({ ...VALID_PRODUCT, aisle: 'frozen-foods' })).toThrow();
  });
});
