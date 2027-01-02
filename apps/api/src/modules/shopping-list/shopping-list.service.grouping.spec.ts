import { ShoppingListService } from './shopping-list.service';
import {
  ANCHOR_DATE,
  HOUSEHOLD_ID,
  makeManualRow,
  MANUAL_ITEM_ID,
  MANUAL_ITEM_ID_2,
  MANUAL_ITEM_ID_3,
  USER_ID,
} from './shopping-list.test-fixtures';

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
      create: vi.fn(),
      createMany: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
      delete: vi.fn(),
    },
  };
  prisma.user.findUnique.mockResolvedValue({ activeHouseholdId: HOUSEHOLD_ID });
  prisma.householdMember.findMany.mockResolvedValue([{ userId: USER_ID }]);
  prisma.mealPlanEntry.findMany.mockResolvedValue([]);
  prisma.shoppingListItem.findMany.mockResolvedValue([]);

  return { service: new ShoppingListService(prisma as never), itemMocks: prisma.shoppingListItem };
}

const getQuery = () => ({ anchorDate: ANCHOR_DATE, dates: [ANCHOR_DATE] });

describe('ShoppingListService manual row grouping', () => {
  it('should group identical unchecked manual rows into one expandable item with per-source provenance', async () => {
    const { service, itemMocks } = setup();
    const firstTest = makeManualRow({ id: MANUAL_ITEM_ID, name: 'test', quantity: 1, unit: 'pcs', aisle: 'other' });
    const secondTest = makeManualRow({
      id: MANUAL_ITEM_ID_2,
      name: 'Test',
      quantity: 2,
      unit: 'pcs',
      aisle: 'other',
    });
    itemMocks.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([firstTest, secondTest]);

    const result = await service.get(USER_ID, getQuery());

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: MANUAL_ITEM_ID,
      name: 'test',
      quantity: 3,
      unit: 'pcs',
      isManual: true,
      checked: false,
    });
    expect(result.items[0]?.sources).toEqual([
      expect.objectContaining({
        kind: 'manual',
        label: 'test',
        quantity: 1,
        unit: 'pcs',
        shoppingListItemId: MANUAL_ITEM_ID,
      }),
      expect.objectContaining({
        kind: 'manual',
        label: 'Test',
        quantity: 2,
        unit: 'pcs',
        shoppingListItemId: secondTest.id,
      }),
    ]);
    expect(result.toBuyCount).toBe(1);
  });

  it('should group checked manual rows together and never merge them with unchecked rows', async () => {
    const { service, itemMocks } = setup();
    const checkedFirst = makeManualRow({
      id: MANUAL_ITEM_ID,
      name: 'test',
      quantity: 1,
      unit: 'pcs',
      aisle: 'other',
      checked: true,
    });
    const checkedSecond = makeManualRow({
      id: MANUAL_ITEM_ID_2,
      name: 'test',
      quantity: 2,
      unit: 'pcs',
      aisle: 'other',
      checked: true,
    });
    const unchecked = makeManualRow({
      id: MANUAL_ITEM_ID_3,
      name: 'test',
      quantity: 5,
      unit: 'pcs',
      aisle: 'other',
    });
    itemMocks.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([checkedFirst, checkedSecond, unchecked]);

    const result = await service.get(USER_ID, getQuery());

    const grouped = result.items.find(item => item.checked);
    expect(grouped).toMatchObject({ id: MANUAL_ITEM_ID, quantity: 3, checked: true, isManual: true });
    expect(grouped?.sources).toHaveLength(2);
    const open = result.items.find(item => !item.checked);
    expect(open).toMatchObject({ id: unchecked.id, quantity: 5, checked: false });
    expect(open?.sources).toHaveLength(1);
  });

  it('should group compatible volume units into ml and keep gram rows separate', async () => {
    const { service, itemMocks } = setup();
    const tsp = makeManualRow({ id: MANUAL_ITEM_ID, name: 'test', quantity: 2, unit: 'tsp', aisle: 'spices' });
    const ml = makeManualRow({
      id: MANUAL_ITEM_ID_2,
      name: 'Test',
      quantity: 30,
      unit: 'ml',
      aisle: 'spices',
    });
    const grams = makeManualRow({
      id: MANUAL_ITEM_ID_3,
      name: 'test',
      quantity: 5,
      unit: 'g',
      aisle: 'spices',
    });
    itemMocks.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([tsp, ml, grams]);

    const result = await service.get(USER_ID, getQuery());

    const volume = result.items.find(item => item.unit === 'ml');
    expect(volume).toMatchObject({ name: 'test', quantity: 40, unit: 'ml' });
    expect(volume?.sources).toHaveLength(2);
    expect(result.items.find(item => item.unit === 'g')).toMatchObject({
      quantity: 5,
      unit: 'g',
      sources: expect.any(Array),
    });
    expect(result.items).toHaveLength(2);
  });

  it('should emit a lone manual spoon row unchanged with its own unit', async () => {
    const { service, itemMocks } = setup();
    const loneTsp = makeManualRow({ id: MANUAL_ITEM_ID, name: 'test', quantity: 2, unit: 'tsp', aisle: 'spices' });
    itemMocks.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([loneTsp]);

    const result = await service.get(USER_ID, getQuery());

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ name: 'test', quantity: 2, unit: 'tsp', isManual: true });
    expect(result.items[0]?.sources).toHaveLength(1);
  });
});
