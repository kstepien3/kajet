import { NotFoundException } from '@nestjs/common';

import { ShoppingListService } from './shopping-list.service';
import {
  ANCHOR_DATE,
  ANCHOR_DAY,
  HOUSEHOLD_ID,
  makeEntry,
  makeItemRow,
  makeManualRow,
  makeOatsRecipe,
  MANUAL_ITEM_ID,
  MILK_ITEM_ID,
  OATS_ITEM_ID,
  RECIPE_ID,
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
  prisma.recipe.findMany.mockResolvedValue([]);
  prisma.product.findMany.mockResolvedValue([]);
  prisma.pantryStaple.findMany.mockResolvedValue([]);
  prisma.shoppingListItem.findMany.mockResolvedValue([]);

  const service = new ShoppingListService(prisma as never);
  return {
    service,
    prisma,
    entryMocks: prisma.mealPlanEntry,
    recipeMocks: prisma.recipe,
    itemMocks: prisma.shoppingListItem,
    stapleMocks: prisma.pantryStaple,
  };
}

function getQuery(dates: readonly string[] = [ANCHOR_DATE]) {
  return { anchorDate: ANCHOR_DATE, dates: [...dates] };
}

describe('ShoppingListService get', () => {
  it('should reject callers without an active Household', async () => {
    const { service, prisma } = setup();
    prisma.user.findUnique.mockResolvedValue({ activeHouseholdId: null });

    await expect(service.get(USER_ID, getQuery())).rejects.toThrow(NotFoundException);
  });

  it('should read household entries across dates with the legacy null-household member filter', async () => {
    const { service, entryMocks } = setup();

    await service.get(USER_ID, getQuery(['2027-01-04', '2027-01-05']));

    expect(entryMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          planDate: { in: [ANCHOR_DAY, new Date('2027-01-05T00:00:00.000Z')] },
          OR: [{ householdId: HOUSEHOLD_ID }, { householdId: null, userId: { in: [USER_ID] } }],
        },
      })
    );
  });

  it('should aggregate recipe entries into non-manual rows anchored on the anchor date with day meal counts', async () => {
    const { service, entryMocks, recipeMocks, itemMocks } = setup();
    entryMocks.findMany.mockResolvedValue([makeEntry()]);
    recipeMocks.findMany.mockResolvedValue([makeOatsRecipe()]);
    itemMocks.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([makeItemRow()]).mockResolvedValueOnce([]);

    const result = await service.get(USER_ID, getQuery());

    expect(recipeMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: [RECIPE_ID] }, ownerUserId: { in: [USER_ID] } } })
    );
    expect(itemMocks.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          householdId: HOUSEHOLD_ID,
          planWeekStart: ANCHOR_DAY,
          isManual: false,
          aggregationKey: 'name:rolled oats|g',
          name: 'Rolled oats',
          quantity: 50,
          memberIds: [USER_ID],
        }),
        expect.objectContaining({
          householdId: HOUSEHOLD_ID,
          planWeekStart: ANCHOR_DAY,
          isManual: false,
          aggregationKey: 'name:milk|ml',
          name: 'Milk',
          quantity: 100,
          memberIds: [USER_ID],
        }),
      ],
    });
    expect(result.plannedMealsCount).toBe(1);
    expect(result.dayMealCounts).toEqual({ [ANCHOR_DATE]: 1 });
    expect(result.toBuyCount).toBe(1);
    expect(result.items).toEqual([
      expect.objectContaining({
        id: OATS_ITEM_ID,
        name: 'Rolled oats',
        quantity: 50,
        checked: false,
        isManual: false,
        sources: [
          expect.objectContaining({ kind: 'recipe', label: 'Overnight Oats', mealPlanEntryId: expect.any(String) }),
        ],
      }),
    ]);
  });

  it('should scale recipe ingredients by cook portions and skip Eating Out entries from aggregation', async () => {
    const { service, entryMocks, recipeMocks, itemMocks } = setup();
    entryMocks.findMany.mockResolvedValue([
      makeEntry({ id: '550e8400-e29b-41d4-a716-446655440071', cookPortions: 2 }),
      makeEntry({ id: '550e8400-e29b-41d4-a716-446655440072', eatingOut: true }),
    ]);
    recipeMocks.findMany.mockResolvedValue([makeOatsRecipe()]);
    itemMocks.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([makeItemRow({ quantity: 100 })])
      .mockResolvedValueOnce([]);

    const result = await service.get(USER_ID, getQuery());

    const createData = itemMocks.createMany.mock.calls[0][0].data[0];
    expect(createData.quantity).toBe(100);
    expect(result.plannedMealsCount).toBe(2);
    expect(result.dayMealCounts).toEqual({ [ANCHOR_DATE]: 2 });
  });

  it('should exclude pantry staple matches from the aggregation', async () => {
    const { service, entryMocks, recipeMocks, itemMocks, stapleMocks } = setup();
    entryMocks.findMany.mockResolvedValue([makeEntry()]);
    recipeMocks.findMany.mockResolvedValue([
      makeOatsRecipe({
        ingredients: [{ id: 'ing-salt', customName: 'Salt', quantity: 5, unit: 'g', aisle: 'spices' }],
      }),
    ]);
    stapleMocks.findMany.mockResolvedValue([
      { id: '550e8400-e29b-41d4-a716-446655440063', name: 'salt', productId: null },
    ]);
    itemMocks.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([]);

    const result = await service.get(USER_ID, getQuery());

    expect(stapleMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { householdId: HOUSEHOLD_ID } })
    );
    expect(itemMocks.createMany).not.toHaveBeenCalled();
    expect(result.items).toEqual([]);
    expect(result.toBuyCount).toBe(0);
  });

  it('should expand recipe-linked Compound Meal components through the linked recipe', async () => {
    const { service, entryMocks, recipeMocks, itemMocks } = setup();
    entryMocks.findMany.mockResolvedValue([
      makeEntry({
        recipeId: null,
        components: [{ id: 'comp-oats', label: 'Overnight Oats', eatGrams: 250, recipeId: RECIPE_ID }],
        customLabel: 'Slow morning',
      }),
    ]);
    recipeMocks.findMany.mockResolvedValue([makeOatsRecipe()]);
    itemMocks.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([makeItemRow({ quantity: 50 })])
      .mockResolvedValueOnce([]);

    const result = await service.get(USER_ID, getQuery());

    const createData = itemMocks.createMany.mock.calls[0][0].data[0];
    expect(createData.quantity).toBe(50);
    expect(result.items[0]).toMatchObject({ quantity: 50 });
    expect(result.items[0].sources[0]).toMatchObject({ kind: 'compound', label: 'Overnight Oats' });
  });

  it('should update existing rows without resetting checked and prune only stale unchecked rows', async () => {
    const { service, entryMocks, recipeMocks, itemMocks } = setup();
    entryMocks.findMany.mockResolvedValue([makeEntry()]);
    recipeMocks.findMany.mockResolvedValue([makeOatsRecipe()]);
    const checkedRow = makeItemRow({ checked: true, quantity: 40 });
    const staleRow = makeItemRow({
      id: MILK_ITEM_ID,
      aggregationKey: 'name:butter|g',
      name: 'Butter',
      unit: 'g',
      aisle: 'dairy',
      quantity: 200,
    });
    itemMocks.findMany
      .mockResolvedValueOnce([checkedRow, staleRow])
      .mockResolvedValueOnce([checkedRow])
      .mockResolvedValueOnce([]);

    await service.get(USER_ID, getQuery());

    const updateCall = itemMocks.update.mock.calls[0][0];
    expect(updateCall.where).toEqual({ id: checkedRow.id });
    expect(updateCall.data).not.toHaveProperty('checked');
    expect(updateCall.data.quantity).toBe(50);
    expect(itemMocks.deleteMany).toHaveBeenCalledWith({
      where: {
        householdId: HOUSEHOLD_ID,
        planWeekStart: ANCHOR_DAY,
        isManual: false,
        checked: false,
        aggregationKey: { notIn: ['name:rolled oats|g', 'name:milk|ml'] },
      },
    });
  });

  it('should visually merge unchecked manual rows into matching auto items and keep unmatched ones separate', async () => {
    const { service, entryMocks, recipeMocks, itemMocks } = setup();
    entryMocks.findMany.mockResolvedValue([makeEntry()]);
    recipeMocks.findMany.mockResolvedValue([makeOatsRecipe()]);
    const milkRow = makeItemRow({
      id: MILK_ITEM_ID,
      aggregationKey: 'name:milk|ml',
      name: 'Milk',
      unit: 'ml',
      aisle: 'dairy',
      quantity: 100,
    });
    const manualMilk = makeManualRow({ id: MANUAL_ITEM_ID, name: 'milk', quantity: 2, unit: 'tbsp' });
    const manualBread = makeManualRow({ id: '550e8400-e29b-41d4-a716-446655440065' });
    itemMocks.findMany
      .mockResolvedValueOnce([milkRow])
      .mockResolvedValueOnce([makeItemRow(), milkRow])
      .mockResolvedValueOnce([manualMilk, manualBread]);

    const result = await service.get(USER_ID, getQuery());

    const merged = result.items.find(item => item.name === 'Milk');
    expect(merged).toMatchObject({ id: MILK_ITEM_ID, quantity: 130, checked: false, isManual: false });
    expect(merged?.sources).toContainEqual(
      expect.objectContaining({ kind: 'manual', quantity: 2, unit: 'tbsp', shoppingListItemId: MANUAL_ITEM_ID })
    );
    const bread = result.items.find(item => item.name === 'Sourdough bread');
    expect(bread).toMatchObject({ id: manualBread.id, aggregationKey: null, isManual: true });
    expect(bread?.sources).toEqual([
      expect.objectContaining({ kind: 'manual', label: 'Sourdough bread', shoppingListItemId: manualBread.id }),
    ]);
    expect(result.toBuyCount).toBe(3);
  });

  it('should sort unchecked items first within each aisle and keep checked rows at the bottom', async () => {
    const { service, entryMocks, recipeMocks, itemMocks } = setup();
    entryMocks.findMany.mockResolvedValue([makeEntry()]);
    recipeMocks.findMany.mockResolvedValue([makeOatsRecipe()]);
    const checkedMilk = makeItemRow({
      id: MILK_ITEM_ID,
      aggregationKey: 'name:milk|ml',
      name: 'Milk',
      unit: 'ml',
      aisle: 'dairy',
      quantity: 100,
      checked: true,
    });
    itemMocks.findMany
      .mockResolvedValueOnce([checkedMilk])
      .mockResolvedValueOnce([checkedMilk, makeItemRow()])
      .mockResolvedValueOnce([]);

    const result = await service.get(USER_ID, getQuery());

    expect(result.items.map(item => item.name)).toEqual(['Milk', 'Rolled oats']);
    expect(result.items.map(item => item.checked)).toEqual([true, false]);
    expect(result.toBuyCount).toBe(1);
  });

  it('should emit kind pantry for rows linked to a Pantry Staple both standalone and merged', async () => {
    const { service, entryMocks, recipeMocks, itemMocks } = setup();
    entryMocks.findMany.mockResolvedValue([makeEntry()]);
    recipeMocks.findMany.mockResolvedValue([makeOatsRecipe()]);
    const milkRow = makeItemRow({
      id: MILK_ITEM_ID,
      aggregationKey: 'name:milk|ml',
      name: 'Milk',
      unit: 'ml',
      aisle: 'dairy',
      quantity: 100,
    });
    const pantryMilk = makeManualRow({
      id: MANUAL_ITEM_ID,
      name: 'Milk',
      quantity: 2,
      unit: 'tbsp',
      pantryStapleId: '550e8400-e29b-41d4-a716-446655440063',
    });
    const pantrySalt = makeManualRow({
      id: '550e8400-e29b-41d4-a716-446655440065',
      name: 'Salt',
      quantity: 1,
      unit: 'pcs',
      aisle: 'spices',
      pantryStapleId: '550e8400-e29b-41d4-a716-446655440064',
    });
    itemMocks.findMany
      .mockResolvedValueOnce([milkRow])
      .mockResolvedValueOnce([makeItemRow(), milkRow])
      .mockResolvedValueOnce([pantryMilk, pantrySalt]);

    const result = await service.get(USER_ID, getQuery());

    const merged = result.items.find(item => item.name === 'Milk');
    expect(merged?.sources).toContainEqual(
      expect.objectContaining({ kind: 'pantry', quantity: 2, unit: 'tbsp', shoppingListItemId: MANUAL_ITEM_ID })
    );
    const standalone = result.items.find(item => item.name === 'Salt');
    expect(standalone?.sources).toEqual([
      expect.objectContaining({ kind: 'pantry', label: 'Salt', shoppingListItemId: pantrySalt.id }),
    ]);
  });
});
