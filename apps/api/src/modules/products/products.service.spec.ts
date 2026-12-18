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
  const productMocks = { findMany: vi.fn() };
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
      where: { ownerUserId: USER_ID },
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

  it('should return an empty list when the Member owns no products', async () => {
    const { service, productMocks } = setup();
    productMocks.findMany.mockResolvedValueOnce([]);

    await expect(service.list(USER_ID)).resolves.toEqual([]);
  });
});
