import { NotFoundException } from '@nestjs/common';

import { SupermarketAisle } from '../../generated/prisma/client';
import type { PantryStapleRecord } from './pantry-staples.mapper';
import { PantryStaplesService } from './pantry-staples.service';

const USER_ID = '550e8400-e29b-41d4-a716-446655440001';
const HOUSEHOLD_ID = '550e8400-e29b-41d4-a716-446655440050';
const STAPLE_ID = '550e8400-e29b-41d4-a716-446655440063';
const PRODUCT_ID = '550e8400-e29b-41d4-a716-446655440030';
const ANCHOR_DATE = '2027-01-04';
const ANCHOR_DAY = new Date('2027-01-04T00:00:00.000Z');
const FIXED_NOW = new Date('2027-01-03T09:00:00.000Z');

function makeStaple(overrides?: Partial<PantryStapleRecord>): PantryStapleRecord {
  return {
    id: STAPLE_ID,
    householdId: HOUSEHOLD_ID,
    name: 'Olive oil',
    productId: null,
    aisle: SupermarketAisle.produce,
    defaultQuantity: 2,
    defaultUnit: 'ml',
    lastBoughtAt: null,
    isLow: true,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
    ...overrides,
  };
}

function setup() {
  const prisma = {
    user: { findUnique: vi.fn() },
    pantryStaple: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
    shoppingListItem: { findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    product: { findFirst: vi.fn() },
  };
  prisma.user.findUnique.mockResolvedValue({ activeHouseholdId: HOUSEHOLD_ID });
  prisma.pantryStaple.findMany.mockResolvedValue([]);
  prisma.shoppingListItem.findMany.mockResolvedValue([]);

  const service = new PantryStaplesService(prisma as never);
  return {
    service,
    prisma,
    stapleMocks: prisma.pantryStaple,
    itemMocks: prisma.shoppingListItem,
    productMocks: prisma.product,
  };
}

describe('PantryStaplesService list', () => {
  it('should populate isOnList and onListQuantity from unchecked staple rows with a compatible unit', async () => {
    const { service, stapleMocks, itemMocks } = setup();
    const oil = makeStaple();
    const salt = makeStaple({ id: '550e8400-e29b-41d4-a716-446655440064', name: 'Salt' });
    stapleMocks.findMany.mockResolvedValue([oil, salt]);
    itemMocks.findMany.mockResolvedValue([
      {
        id: '550e8400-e29b-41d4-a716-446655440070',
        pantryStapleId: STAPLE_ID,
        productId: null,
        name: 'Olive oil',
        quantity: 2,
        unit: 'ml',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440071',
        pantryStapleId: STAPLE_ID,
        productId: null,
        name: 'Olive oil',
        quantity: 1.5,
        unit: 'tbsp',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440072',
        pantryStapleId: null,
        productId: null,
        name: 'Unrelated',
        quantity: 9,
        unit: 'pcs',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440073',
        pantryStapleId: null,
        productId: null,
        name: '  olive oil ',
        quantity: 500,
        unit: 'g',
      },
      {
        id: '550e8400-e29b-41d4-a716-446655440074',
        pantryStapleId: null,
        productId: null,
        name: '  salt ',
        quantity: 0.5,
        unit: 'tbsp',
      },
    ]);

    const result = await service.list(USER_ID, { anchorDate: ANCHOR_DATE });

    expect(itemMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { householdId: HOUSEHOLD_ID, planWeekStart: ANCHOR_DAY, checked: false },
      })
    );
    expect(result).toEqual([
      expect.objectContaining({ id: STAPLE_ID, isOnList: true, onListQuantity: 24.5, onListUnit: 'ml' }),
      expect.objectContaining({ id: salt.id, isOnList: true, onListQuantity: 0.5, onListUnit: 'tbsp' }),
    ]);
  });

  it('should reject callers without an active Household', async () => {
    const { service, prisma } = setup();
    prisma.user.findUnique.mockResolvedValue({ activeHouseholdId: null });

    await expect(service.list(USER_ID, { anchorDate: ANCHOR_DATE })).rejects.toThrow(NotFoundException);
  });
});

describe('PantryStaplesService create and update', () => {
  it('should create a staple with mapped enums and defaults', async () => {
    const { service, stapleMocks, productMocks } = setup();
    productMocks.findFirst.mockResolvedValue({ id: PRODUCT_ID });
    stapleMocks.create.mockResolvedValueOnce(
      makeStaple({ productId: PRODUCT_ID, defaultQuantity: 1, defaultUnit: 'pcs' })
    );

    const created = await service.create(USER_ID, {
      name: 'Olive oil',
      productId: PRODUCT_ID,
      aisle: 'produce',
      defaultQuantity: 1,
      defaultUnit: 'pcs',
    });

    expect(stapleMocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          householdId: HOUSEHOLD_ID,
          name: 'Olive oil',
          productId: PRODUCT_ID,
          aisle: 'produce',
          defaultQuantity: 1,
          defaultUnit: 'pcs',
        }),
      })
    );
    expect(created).toMatchObject({ isOnList: false, onListQuantity: null, onListUnit: null });
  });

  it('should 404 when referencing a Product the caller cannot use', async () => {
    const { service, productMocks, stapleMocks } = setup();
    productMocks.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.create(USER_ID, {
        name: 'Olive oil',
        productId: PRODUCT_ID,
        aisle: 'produce',
        defaultQuantity: 1,
        defaultUnit: 'pcs',
      })
    ).rejects.toThrow(NotFoundException);
    expect(stapleMocks.create).not.toHaveBeenCalled();
  });

  it('should 404 on update of a foreign staple and apply only provided fields', async () => {
    const { service, stapleMocks } = setup();
    stapleMocks.findFirst.mockResolvedValueOnce(null);
    await expect(service.update(USER_ID, STAPLE_ID, { name: 'X' })).rejects.toThrow(NotFoundException);

    stapleMocks.findFirst.mockResolvedValueOnce(makeStaple());
    stapleMocks.update.mockResolvedValueOnce(makeStaple({ name: 'Cold-pressed olive oil' }));

    const updated = await service.update(USER_ID, STAPLE_ID, { name: 'Cold-pressed olive oil' });

    expect(stapleMocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: STAPLE_ID }, data: { name: 'Cold-pressed olive oil' } })
    );
    expect(updated.name).toBe('Cold-pressed olive oil');
  });

  it('should delete only Household-scoped staples and 404 otherwise', async () => {
    const { service, stapleMocks } = setup();
    stapleMocks.deleteMany.mockResolvedValueOnce({ count: 1 });
    await service.remove(USER_ID, STAPLE_ID);
    expect(stapleMocks.deleteMany).toHaveBeenCalledWith({ where: { id: STAPLE_ID, householdId: HOUSEHOLD_ID } });

    stapleMocks.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.remove(USER_ID, STAPLE_ID)).rejects.toThrow(NotFoundException);
  });
});

describe('PantryStaplesService addToList', () => {
  it('should increment the existing unchecked row linked by pantryStapleId instead of duplicating', async () => {
    const { service, stapleMocks, itemMocks } = setup();
    stapleMocks.findFirst.mockResolvedValueOnce(makeStaple());
    itemMocks.findMany
      .mockResolvedValueOnce([
        {
          id: '550e8400-e29b-41d4-a716-446655440060',
          pantryStapleId: STAPLE_ID,
          productId: null,
          name: 'Olive oil',
          quantity: 100,
          unit: 'ml',
        },
      ])
      .mockResolvedValueOnce([
        {
          id: '550e8400-e29b-41d4-a716-446655440060',
          pantryStapleId: STAPLE_ID,
          productId: null,
          name: 'Olive oil',
          quantity: 102,
          unit: 'ml',
        },
      ]);

    const result = await service.addToList(USER_ID, STAPLE_ID, { anchorDate: ANCHOR_DATE });

    expect(itemMocks.update).toHaveBeenCalledWith({
      where: { id: '550e8400-e29b-41d4-a716-446655440060' },
      data: { quantity: 102, pantryStapleId: STAPLE_ID },
    });
    expect(itemMocks.create).not.toHaveBeenCalled();
    expect(stapleMocks.update).toHaveBeenCalledWith({ where: { id: STAPLE_ID }, data: { isLow: true } });
    expect(result).toMatchObject({ isLow: true, isOnList: true, onListQuantity: 102, onListUnit: 'ml' });
  });

  it('should match a fallback row by trimmed lowercase name with a compatible unit, normalize to ml, and link it', async () => {
    const { service, stapleMocks, itemMocks } = setup();
    stapleMocks.findFirst.mockResolvedValueOnce(makeStaple({ name: 'Olive oil' }));
    itemMocks.findMany
      .mockResolvedValueOnce([
        {
          id: '550e8400-e29b-41d4-a716-446655440060',
          pantryStapleId: null,
          productId: null,
          name: '  olive OIL ',
          quantity: 2,
          unit: 'tbsp',
        },
      ])
      .mockResolvedValueOnce([
        {
          id: '550e8400-e29b-41d4-a716-446655440060',
          pantryStapleId: STAPLE_ID,
          productId: null,
          name: '  olive OIL ',
          quantity: 32,
          unit: 'ml',
        },
      ]);

    const result = await service.addToList(USER_ID, STAPLE_ID, { anchorDate: ANCHOR_DATE });

    expect(itemMocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ quantity: 32, unit: 'ml', pantryStapleId: STAPLE_ID }),
      })
    );
    expect(itemMocks.create).not.toHaveBeenCalled();
    expect(result).toMatchObject({ isOnList: true, onListQuantity: 32, onListUnit: 'ml' });
  });

  it('should insert a manual item when no unchecked row has a compatible unit', async () => {
    const { service, stapleMocks, itemMocks } = setup();
    stapleMocks.findFirst.mockResolvedValueOnce(makeStaple());
    itemMocks.findMany
      .mockResolvedValueOnce([
        {
          id: '550e8400-e29b-41d4-a716-446655440060',
          pantryStapleId: null,
          productId: null,
          name: 'Olive oil',
          quantity: 500,
          unit: 'g',
        },
      ])
      .mockResolvedValueOnce([
        {
          id: '550e8400-e29b-41d4-a716-446655440061',
          pantryStapleId: STAPLE_ID,
          productId: null,
          name: 'Olive oil',
          quantity: 2,
          unit: 'ml',
        },
      ]);

    const result = await service.addToList(USER_ID, STAPLE_ID, { anchorDate: ANCHOR_DATE });

    expect(itemMocks.update).not.toHaveBeenCalled();
    expect(itemMocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          householdId: HOUSEHOLD_ID,
          name: 'Olive oil',
          quantity: 2,
          unit: 'ml',
          isManual: true,
          pantryStapleId: STAPLE_ID,
          planWeekStart: ANCHOR_DAY,
        }),
      })
    );
    expect(result).toMatchObject({ isOnList: true, onListQuantity: 2, onListUnit: 'ml' });
  });

  it('should 404 when the staple is missing or foreign to the Household', async () => {
    const { service, stapleMocks, itemMocks } = setup();
    stapleMocks.findFirst.mockResolvedValueOnce(null);

    await expect(service.addToList(USER_ID, STAPLE_ID, { anchorDate: ANCHOR_DATE })).rejects.toThrow(NotFoundException);
    expect(itemMocks.create).not.toHaveBeenCalled();
  });
});
