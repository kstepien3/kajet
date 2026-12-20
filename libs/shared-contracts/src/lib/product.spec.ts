import { describe, expect, it } from 'vitest';

import { CreatePersonalProductSchema, ProductQuerySchema, ProductResponseSchema } from './product';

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

describe('CreatePersonalProductSchema', () => {
  it('should default aisle to other and defaultUnit to g while trimming the name', () => {
    const parsed = CreatePersonalProductSchema.parse({
      name: '  Protein Bar  ',
      macrosPer100g: { kcal: 350, proteinG: 30, carbsG: 36, fatG: 10 },
    });
    expect(parsed).toEqual({
      name: 'Protein Bar',
      aisle: 'other',
      defaultUnit: 'g',
      macrosPer100g: { kcal: 350, proteinG: 30, carbsG: 36, fatG: 10 },
    });
  });

  it('should accept piece metadata and brand for per-piece personal products', () => {
    const parsed = CreatePersonalProductSchema.parse({
      name: 'Drożdżówka',
      brand: 'Oak Farm',
      aisle: 'bakery',
      defaultUnit: 'pcs',
      gramsPerPiece: 100,
      macrosPer100g: { kcal: 350, proteinG: 6, carbsG: 45, fatG: 12 },
    });
    expect(parsed.defaultUnit).toBe('pcs');
    expect(parsed.gramsPerPiece).toBe(100);
    expect(parsed.brand).toBe('Oak Farm');
  });

  it('should reject an empty name, negative macros, and a non-positive gramsPerPiece', () => {
    const macros = { kcal: 100, proteinG: 5, carbsG: 10, fatG: 3 };
    expect(() => CreatePersonalProductSchema.parse({ name: '   ', macrosPer100g: macros })).toThrow();
    expect(() => CreatePersonalProductSchema.parse({ name: 'Bar', macrosPer100g: { ...macros, kcal: -1 } })).toThrow();
    expect(() => CreatePersonalProductSchema.parse({ name: 'Bar', gramsPerPiece: 0, macrosPer100g: macros })).toThrow();
  });
});

describe('ProductQuerySchema', () => {
  it('should trim the search term and drop empty values', () => {
    expect(ProductQuerySchema.parse({ search: '  greek ' }).search).toBe('greek');
    expect(ProductQuerySchema.parse({ search: '   ' }).search).toBeUndefined();
    expect(ProductQuerySchema.parse({}).search).toBeUndefined();
  });

  it('should reject an over-long search term', () => {
    expect(() => ProductQuerySchema.parse({ search: 'x'.repeat(121) })).toThrow();
  });
});
