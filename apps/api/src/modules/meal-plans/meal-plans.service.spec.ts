import { BadRequestException, NotFoundException } from '@nestjs/common';

import { EatUnit, MealSlot, Prisma } from '../../generated/prisma/client';
import { MealPlansService } from './meal-plans.service';
import { ENTRY_ID, makeEntryRecord, MONDAY, OTHER_USER_ID, RECIPE_ID, SUNDAY, TUESDAY, USER_ID } from './test-fixtures';

function setup() {
  const entryMocks = { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), deleteMany: vi.fn() };
  const recipeMocks = { findFirst: vi.fn(), findMany: vi.fn() };
  const productMocks = { findMany: vi.fn() };
  const userMocks = { findUnique: vi.fn() };
  const txEntryMocks = { findMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn() };
  const tx = { mealPlanEntry: txEntryMocks };
  const prisma = {
    mealPlanEntry: entryMocks,
    recipe: recipeMocks,
    product: productMocks,
    user: userMocks,
    $transaction: vi.fn((callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
  };
  const service = new MealPlansService(prisma as never);
  return { service, entryMocks, recipeMocks, productMocks, userMocks, txEntryMocks };
}

describe('MealPlansService', () => {
  it('should scope listWeek to userId and derive the Monday-Sunday window from a mid-week weekStart', async () => {
    const { service, entryMocks } = setup();
    entryMocks.findMany.mockResolvedValueOnce([]);

    await service.listWeek(USER_ID, { weekStart: '2027-01-06' });

    expect(entryMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: USER_ID, planDate: { gte: MONDAY, lte: SUNDAY } },
        orderBy: [{ planDate: 'asc' }, { slot: 'asc' }],
      })
    );
  });

  it('should reject create when recipeId is not owned by the user and 404 on update of foreign entries', async () => {
    const { service, entryMocks, recipeMocks } = setup();
    recipeMocks.findFirst.mockResolvedValueOnce(null);

    const createRejection = service.create(USER_ID, {
      planDate: '2027-01-04',
      slot: 'breakfast',
      recipeId: RECIPE_ID,
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });
    await expect(createRejection).rejects.toThrow(NotFoundException);
    expect(recipeMocks.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: RECIPE_ID, ownerUserId: USER_ID },
      })
    );
    expect(entryMocks.create).not.toHaveBeenCalled();

    entryMocks.findFirst.mockResolvedValueOnce(null);
    const updateRejection = service.update(USER_ID, ENTRY_ID, { eatingOut: true });
    await expect(updateRejection).rejects.toThrow(NotFoundException);
  });

  it('should create entries with contract defaults mapped to Prisma enums and UTC-midnight plan dates', async () => {
    const { service, entryMocks, recipeMocks } = setup();
    recipeMocks.findFirst.mockResolvedValueOnce({ id: RECIPE_ID });
    entryMocks.create.mockResolvedValueOnce(makeEntryRecord());

    const created = await service.create(USER_ID, {
      planDate: '2027-01-04',
      slot: 'breakfast',
      recipeId: RECIPE_ID,
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    expect(entryMocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: USER_ID,
          planDate: MONDAY,
          slot: MealSlot.breakfast,
          recipeId: RECIPE_ID,
          cookPortions: 1,
          eatPortions: 1,
          eatUnit: EatUnit.portion,
          eatingOut: false,
          customLabel: null,
        }),
      })
    );
    expect(created).toMatchObject({
      id: ENTRY_ID,
      entryKind: 'recipe',
      planDate: '2027-01-04',
      computedMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
    });
  });

  it('should reject updates that would leave an entry without any shape or custom label', async () => {
    const { service, entryMocks } = setup();
    entryMocks.findFirst.mockResolvedValueOnce(makeEntryRecord());

    const rejection = service.update(USER_ID, ENTRY_ID, { recipeId: null });
    await expect(rejection).rejects.toThrow(BadRequestException);
    expect(entryMocks.update).not.toHaveBeenCalled();
  });

  it('should verify ownership of a replacement recipeId on update', async () => {
    const { service, entryMocks, recipeMocks } = setup();
    entryMocks.findFirst.mockResolvedValueOnce(makeEntryRecord());
    recipeMocks.findFirst.mockResolvedValueOnce(null);

    const rejection = service.update(USER_ID, ENTRY_ID, { recipeId: '550e8400-e29b-41d4-a716-446655440099' });
    await expect(rejection).rejects.toThrow(NotFoundException);
    expect(entryMocks.update).not.toHaveBeenCalled();
  });

  it('should apply only the provided partial fields on update', async () => {
    const { service, entryMocks } = setup();
    entryMocks.findFirst.mockResolvedValueOnce(makeEntryRecord());
    entryMocks.update.mockResolvedValueOnce(
      makeEntryRecord({ slot: MealSlot.supper, cookPortions: 1.5, planDate: TUESDAY })
    );

    const updated = await service.update(USER_ID, ENTRY_ID, {
      slot: 'supper',
      planDate: '2027-01-05',
      cookPortions: 1.5,
    });

    expect(entryMocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ENTRY_ID },
        data: { slot: MealSlot.supper, planDate: TUESDAY, cookPortions: 1.5 },
      })
    );
    expect(updated).toMatchObject({ planDate: '2027-01-05', slot: 'supper', cookPortions: 1.5 });
  });

  it('should delete entries only when the ownership-scoped delete matches and 404 otherwise', async () => {
    const { service, entryMocks } = setup();
    entryMocks.deleteMany.mockResolvedValueOnce({ count: 0 });

    await expect(service.remove(USER_ID, ENTRY_ID)).rejects.toThrow(NotFoundException);
    expect(entryMocks.deleteMany).toHaveBeenCalledWith({ where: { id: ENTRY_ID, userId: USER_ID } });

    entryMocks.deleteMany.mockResolvedValueOnce({ count: 1 });
    await expect(service.remove(USER_ID, ENTRY_ID)).resolves.toBeUndefined();
  });

  it('should reject repeat-day when source and target dates are the same', async () => {
    const { service, txEntryMocks } = setup();

    const rejection = service.repeatDay(USER_ID, {
      sourceDate: '2027-01-04',
      targetDate: '2027-01-04',
      mode: 'replace',
    });
    await expect(rejection).rejects.toThrow(BadRequestException);
    expect(txEntryMocks.findMany).not.toHaveBeenCalled();
  });

  it('should replace the target day by deleting it before copying source entries', async () => {
    const { service, entryMocks, txEntryMocks } = setup();
    const sourceEntry = makeEntryRecord();
    txEntryMocks.findMany.mockResolvedValueOnce([sourceEntry]);
    txEntryMocks.deleteMany.mockResolvedValueOnce({ count: 1 });
    txEntryMocks.createMany.mockResolvedValueOnce({ count: 1 });
    entryMocks.findMany.mockResolvedValueOnce([
      makeEntryRecord({ id: '550e8400-e29b-41d4-a716-446655440021', planDate: TUESDAY }),
    ]);

    const repeated = await service.repeatDay(USER_ID, {
      sourceDate: '2027-01-04',
      targetDate: '2027-01-05',
      mode: 'replace',
    });

    expect(txEntryMocks.deleteMany).toHaveBeenCalledWith({ where: { userId: USER_ID, planDate: TUESDAY } });
    expect(txEntryMocks.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(
      txEntryMocks.createMany.mock.invocationCallOrder[0]
    );
    expect(txEntryMocks.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            userId: USER_ID,
            planDate: TUESDAY,
            slot: MealSlot.breakfast,
            recipeId: RECIPE_ID,
            quickMacros: Prisma.DbNull,
            components: Prisma.DbNull,
          }),
        ],
      })
    );
    expect(repeated).toHaveLength(1);
    expect(repeated[0]).toMatchObject({ planDate: '2027-01-05', entryKind: 'recipe' });
  });

  it('should keep existing target entries when repeating in append mode', async () => {
    const { service, entryMocks, txEntryMocks } = setup();
    txEntryMocks.findMany.mockResolvedValueOnce([makeEntryRecord()]);
    txEntryMocks.createMany.mockResolvedValueOnce({ count: 1 });
    entryMocks.findMany.mockResolvedValueOnce([makeEntryRecord({ planDate: TUESDAY })]);

    await service.repeatDay(USER_ID, { sourceDate: '2027-01-04', targetDate: '2027-01-05', mode: 'append' });

    expect(txEntryMocks.deleteMany).not.toHaveBeenCalled();
    expect(txEntryMocks.createMany).toHaveBeenCalledTimes(1);
  });

  it('should skip createMany when the source day has no entries', async () => {
    const { service, entryMocks, txEntryMocks } = setup();
    txEntryMocks.findMany.mockResolvedValueOnce([]);
    entryMocks.findMany.mockResolvedValueOnce([]);

    const repeated = await service.repeatDay(USER_ID, {
      sourceDate: '2027-02-01',
      targetDate: '2027-02-08',
      mode: 'replace',
    });

    expect(txEntryMocks.deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER_ID, planDate: new Date('2027-02-08T00:00:00.000Z') } })
    );
    expect(txEntryMocks.createMany).not.toHaveBeenCalled();
    expect(repeated).toEqual([]);
  });

  it('should never read or write entries of another user through repeat-day', async () => {
    const { service, entryMocks, txEntryMocks } = setup();
    txEntryMocks.findMany.mockResolvedValueOnce([]);
    entryMocks.findMany.mockResolvedValueOnce([]);

    await service.repeatDay(OTHER_USER_ID, { sourceDate: '2027-01-04', targetDate: '2027-01-05', mode: 'append' });

    expect(txEntryMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ userId: OTHER_USER_ID }) })
    );
    expect(entryMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ userId: OTHER_USER_ID }) })
    );
  });

  it('should populate householdId from the caller active Household on create', async () => {
    const { service, entryMocks, recipeMocks, userMocks } = setup();
    const householdId = '550e8400-e29b-41d4-a716-446655440040';
    userMocks.findUnique.mockResolvedValueOnce({ activeHouseholdId: householdId });
    recipeMocks.findFirst.mockResolvedValueOnce({ id: RECIPE_ID });
    entryMocks.create.mockResolvedValueOnce(makeEntryRecord({ householdId }));

    await service.create(USER_ID, {
      planDate: '2027-01-04',
      slot: 'breakfast',
      recipeId: RECIPE_ID,
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    expect(entryMocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ userId: USER_ID, householdId }) })
    );
  });

  it('should clone repeated entries into the caller active Household instead of the source row household', async () => {
    const { service, entryMocks, txEntryMocks, userMocks } = setup();
    const householdId = '550e8400-e29b-41d4-a716-446655440040';
    const legacySource = makeEntryRecord({ householdId: null });
    userMocks.findUnique.mockResolvedValueOnce({ activeHouseholdId: householdId });
    txEntryMocks.findMany.mockResolvedValueOnce([legacySource]);
    txEntryMocks.createMany.mockResolvedValueOnce({ count: 1 });
    entryMocks.findMany.mockResolvedValueOnce([]);

    await service.repeatDay(USER_ID, { sourceDate: '2027-01-04', targetDate: '2027-01-05', mode: 'append' });

    expect(txEntryMocks.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [expect.objectContaining({ userId: USER_ID, householdId })],
      })
    );
  });
});
