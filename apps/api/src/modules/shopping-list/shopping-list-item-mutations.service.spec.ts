import { BadRequestException, NotFoundException } from '@nestjs/common';

import { ShoppingListService } from './shopping-list.service';
import {
  ANCHOR_DATE,
  ANCHOR_DAY,
  HOUSEHOLD_ID,
  makeItemRow,
  makeManualRow,
  MANUAL_ITEM_ID,
  PANTRY_STAPLE_ID,
  USER_ID,
} from './shopping-list.test-fixtures';

const ITEM_ID = '550e8400-e29b-41d4-a716-446655440080';

function setup() {
  const prisma = {
    user: { findUnique: vi.fn() },
    householdMember: { findMany: vi.fn() },
    mealPlanEntry: { findMany: vi.fn() },
    recipe: { findMany: vi.fn() },
    product: { findMany: vi.fn() },
    pantryStaple: { findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    shoppingListItem: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
      delete: vi.fn(),
    },
  };
  prisma.user.findUnique.mockResolvedValue({ activeHouseholdId: HOUSEHOLD_ID });
  prisma.shoppingListItem.findFirst.mockResolvedValue(null);
  prisma.pantryStaple.findMany.mockResolvedValue([]);

  const service = new ShoppingListService(prisma as never);
  return { service, prisma, itemMocks: prisma.shoppingListItem, stapleMocks: prisma.pantryStaple };
}

describe('ShoppingListService manual item creation', () => {
  it('should create a manual item anchored on the anchor date with a self-referencing manual source', async () => {
    const { service, itemMocks } = setup();
    itemMocks.create.mockResolvedValueOnce(
      makeManualRow({
        id: ITEM_ID,
        name: 'Sourdough bread',
        quantity: 2,
        unit: 'pcs',
        aisle: 'bakery',
      })
    );

    const created = await service.createManual(USER_ID, {
      anchorDate: ANCHOR_DATE,
      name: 'Sourdough bread',
      quantity: 2,
      unit: 'pcs',
      aisle: 'bakery',
    });

    expect(itemMocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          householdId: HOUSEHOLD_ID,
          name: 'Sourdough bread',
          quantity: 2,
          unit: 'pcs',
          aisle: 'bakery',
          isManual: true,
          planWeekStart: ANCHOR_DAY,
          memberIds: [],
        }),
      })
    );
    expect(created).toMatchObject({ id: ITEM_ID, isManual: true, aggregationKey: null });
    expect(created.sources).toEqual([
      expect.objectContaining({ kind: 'manual', label: 'Sourdough bread', shoppingListItemId: ITEM_ID }),
    ]);
  });
});

describe('ShoppingListService item update', () => {
  it('should 404 when the item is missing or belongs to another Household', async () => {
    const { service, itemMocks } = setup();
    itemMocks.findFirst.mockResolvedValueOnce(null);

    await expect(service.update(USER_ID, ITEM_ID, { checked: true })).rejects.toThrow(NotFoundException);
    expect(itemMocks.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: ITEM_ID, householdId: HOUSEHOLD_ID } })
    );
  });

  it('should set lastBoughtAt and clear isLow when checking an item linked by pantryStapleId', async () => {
    const { service, itemMocks, stapleMocks } = setup();
    const row = makeItemRow({ id: ITEM_ID, pantryStapleId: PANTRY_STAPLE_ID, name: 'Olive oil', unit: 'ml' });
    itemMocks.findFirst.mockResolvedValueOnce(row);
    itemMocks.update.mockResolvedValueOnce({ ...row, checked: true });
    stapleMocks.findFirst.mockResolvedValueOnce({ id: PANTRY_STAPLE_ID });

    const updated = await service.update(USER_ID, ITEM_ID, { checked: true });

    expect(itemMocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: ITEM_ID }, data: { checked: true } })
    );
    expect(stapleMocks.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: PANTRY_STAPLE_ID, householdId: HOUSEHOLD_ID } })
    );
    expect(stapleMocks.update).toHaveBeenCalledWith({
      where: { id: PANTRY_STAPLE_ID },
      data: { lastBoughtAt: expect.any(Date), isLow: false },
    });
    expect(updated.checked).toBe(true);
  });

  it('should fall back to Product identity then trimmed lowercase name when linking the staple on check', async () => {
    const { service, itemMocks, stapleMocks } = setup();
    const productRow = makeItemRow({
      id: ITEM_ID,
      productId: '550e8400-e29b-41d4-a716-446655440030',
      name: 'Olive oil',
    });
    itemMocks.findFirst.mockResolvedValue(productRow);
    itemMocks.update.mockResolvedValue(productRow);
    stapleMocks.findMany.mockResolvedValue([
      { id: '550e8400-e29b-41d4-a716-446655440064', name: 'Olive oil', productId: null },
      { id: PANTRY_STAPLE_ID, name: 'Cold-pressed olive oil', productId: '550e8400-e29b-41d4-a716-446655440030' },
    ]);

    await service.update(USER_ID, ITEM_ID, { checked: true });
    expect(stapleMocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: PANTRY_STAPLE_ID },
        data: { lastBoughtAt: expect.any(Date), isLow: false },
      })
    );

    const nameRow = makeItemRow({ id: ITEM_ID, name: '  olive oil ' });
    itemMocks.findFirst.mockResolvedValue(nameRow);
    stapleMocks.findMany.mockResolvedValue([{ id: PANTRY_STAPLE_ID, name: 'Olive OIL', productId: null }]);

    await service.update(USER_ID, ITEM_ID, { checked: false });
    expect(stapleMocks.update).toHaveBeenLastCalledWith({
      where: { id: PANTRY_STAPLE_ID },
      data: { isLow: true },
    });
  });

  it('should flag isLow again on uncheck without touching lastBoughtAt', async () => {
    const { service, itemMocks, stapleMocks } = setup();
    const row = makeItemRow({ id: ITEM_ID, pantryStapleId: PANTRY_STAPLE_ID, checked: true });
    itemMocks.findFirst.mockResolvedValueOnce(row);
    itemMocks.update.mockResolvedValueOnce({ ...row, checked: false });
    stapleMocks.findFirst.mockResolvedValueOnce({ id: PANTRY_STAPLE_ID });

    await service.update(USER_ID, ITEM_ID, { checked: false });

    expect(stapleMocks.update).toHaveBeenCalledWith({ where: { id: PANTRY_STAPLE_ID }, data: { isLow: true } });
  });

  it('should leave staples untouched when no linked staple matches', async () => {
    const { service, itemMocks, stapleMocks } = setup();
    itemMocks.findFirst.mockResolvedValueOnce(makeItemRow({ id: ITEM_ID }));
    itemMocks.update.mockResolvedValueOnce(makeItemRow({ id: ITEM_ID, checked: true }));

    await service.update(USER_ID, ITEM_ID, { checked: true });

    expect(stapleMocks.update).not.toHaveBeenCalled();
  });

  it('should reject manual field edits on auto-aggregated items', async () => {
    const { service, itemMocks } = setup();
    itemMocks.findFirst.mockResolvedValueOnce(makeItemRow({ id: ITEM_ID, isManual: false }));

    await expect(service.update(USER_ID, ITEM_ID, { name: 'Renamed' })).rejects.toThrow(BadRequestException);
    expect(itemMocks.update).not.toHaveBeenCalled();
  });

  it('should apply mapped manual field edits on manual items', async () => {
    const { service, itemMocks } = setup();
    const row = makeManualRow({ id: ITEM_ID });
    itemMocks.findFirst.mockResolvedValueOnce(row);
    const edited = { ...row, name: 'Rye bread', quantity: 3, unit: 'pcs' as const, aisle: 'bakery' as const };
    itemMocks.update.mockResolvedValueOnce(edited);

    const updated = await service.update(USER_ID, ITEM_ID, {
      name: 'Rye bread',
      quantity: 3,
      unit: 'pcs',
      aisle: 'bakery',
    });

    expect(itemMocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ITEM_ID },
        data: { name: 'Rye bread', quantity: 3, unit: 'pcs', aisle: 'bakery' },
      })
    );
    expect(updated.name).toBe('Rye bread');
  });
});

describe('ShoppingListService item delete', () => {
  it('should delete manual items and 400 on auto-aggregated rows', async () => {
    const { service, itemMocks } = setup();
    itemMocks.findFirst.mockResolvedValueOnce(makeManualRow({ id: ITEM_ID }));

    await service.remove(USER_ID, ITEM_ID);
    expect(itemMocks.delete).toHaveBeenCalledWith({ where: { id: ITEM_ID } });

    itemMocks.findFirst.mockResolvedValueOnce(makeItemRow({ id: ITEM_ID, isManual: false }));
    await expect(service.remove(USER_ID, ITEM_ID)).rejects.toThrow(BadRequestException);
    expect(itemMocks.delete).toHaveBeenCalledTimes(1);
  });

  it('should 404 when the item is missing or foreign to the Household', async () => {
    const { service, itemMocks } = setup();
    itemMocks.findFirst.mockResolvedValueOnce(null);

    await expect(service.remove(USER_ID, MANUAL_ITEM_ID)).rejects.toThrow(NotFoundException);
    expect(itemMocks.delete).not.toHaveBeenCalled();
  });
});
