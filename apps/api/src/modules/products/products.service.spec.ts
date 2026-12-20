import { NotFoundException } from '@nestjs/common';

import { IngredientUnit, Prisma, ProductSource, SupermarketAisle } from '../../generated/prisma/client';
import { PRODUCT_SELECT, type ProductRecord } from './product.mapper';
import { ProductsService } from './products.service';

const USER_ID = '550e8400-e29b-41d4-a716-446655440001';

function makeProductRecord(overrides?: Partial<ProductRecord>): ProductRecord {
  return {
    id: '550e8400-e29b-41d4-a716-446655440030',
    name: 'Greek Yogurt',
    brand: null,
    aisle: 'dairy',
    source: 'personal',
    defaultUnit: 'g',
    gramsPerPiece: null,
    kcalPer100: 59,
    proteinPer100: 10,
    carbsPer100: 3.6,
    fatPer100: 0.4,
    ...overrides,
  };
}

function setup() {
  const productMocks = { findMany: vi.fn(), create: vi.fn(), deleteMany: vi.fn() };
  const prisma = { product: productMocks };
  const service = new ProductsService(prisma as never);
  return { service, productMocks };
}

describe('ProductsService', () => {
  it('should list only the callers own products, ordered by name, with per-100g macros folded into macrosPer100g', async () => {
    const { service, productMocks } = setup();
    productMocks.findMany.mockResolvedValueOnce([makeProductRecord()]);

    const products = await service.list(USER_ID);

    expect(productMocks.findMany).toHaveBeenCalledWith({
      where: { source: ProductSource.personal, ownerUserId: USER_ID },
      orderBy: { name: 'asc' },
      select: PRODUCT_SELECT,
    });
    expect(products).toEqual([
      {
        id: '550e8400-e29b-41d4-a716-446655440030',
        name: 'Greek Yogurt',
        brand: null,
        aisle: 'dairy',
        source: 'personal',
        defaultUnit: 'g',
        gramsPerPiece: null,
        macrosPer100g: { kcal: 59, proteinG: 10, carbsG: 3.6, fatG: 0.4 },
      },
    ]);
  });

  it('should narrow the owner-scoped list to a case-insensitive name substring when search is provided', async () => {
    const { service, productMocks } = setup();
    productMocks.findMany.mockResolvedValueOnce([]);

    await service.list(USER_ID, { search: 'greek' });

    expect(productMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          source: ProductSource.personal,
          ownerUserId: USER_ID,
          name: { contains: 'greek', mode: Prisma.QueryMode.insensitive },
        },
      })
    );
  });

  it('should return an empty list when the Member owns no products', async () => {
    const { service, productMocks } = setup();
    productMocks.findMany.mockResolvedValueOnce([]);

    await expect(service.list(USER_ID)).resolves.toEqual([]);
  });

  it('should create personal products pinned to the caller with defaults and unfolded per-100g macros', async () => {
    const { service, productMocks } = setup();
    productMocks.create.mockResolvedValueOnce(makeProductRecord());

    const created = await service.create(USER_ID, {
      name: 'Greek Yogurt',
      aisle: 'dairy',
      defaultUnit: 'g',
      macrosPer100g: { kcal: 59, proteinG: 10, carbsG: 3.6, fatG: 0.4 },
    });

    expect(productMocks.create).toHaveBeenCalledWith({
      data: {
        source: ProductSource.personal,
        ownerUserId: USER_ID,
        name: 'Greek Yogurt',
        brand: null,
        aisle: SupermarketAisle.dairy,
        defaultUnit: IngredientUnit.g,
        gramsPerPiece: null,
        kcalPer100: 59,
        proteinPer100: 10,
        carbsPer100: 3.6,
        fatPer100: 0.4,
      },
      select: PRODUCT_SELECT,
    });
    expect(created.macrosPer100g).toEqual({ kcal: 59, proteinG: 10, carbsG: 3.6, fatG: 0.4 });
  });

  it('should delete only when the ownership-scoped delete matches and 404 otherwise', async () => {
    const { service, productMocks } = setup();
    productMocks.deleteMany.mockResolvedValueOnce({ count: 0 });

    await expect(service.remove(USER_ID, '550e8400-e29b-41d4-a716-446655440030')).rejects.toThrow(NotFoundException);
    expect(productMocks.deleteMany).toHaveBeenCalledWith({
      where: { id: '550e8400-e29b-41d4-a716-446655440030', source: ProductSource.personal, ownerUserId: USER_ID },
    });

    productMocks.deleteMany.mockResolvedValueOnce({ count: 1 });
    await expect(service.remove(USER_ID, '550e8400-e29b-41d4-a716-446655440030')).resolves.toBeUndefined();
  });
});
