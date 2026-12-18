import { BadRequestException, NotFoundException } from '@nestjs/common';

import { EatUnit, MealSlot, Prisma } from '../../generated/prisma/client';
import type { MealPlanEntryRecord } from './meal-plan.mapper';
import { MealPlansService } from './meal-plans.service';

const USER_ID = '550e8400-e29b-41d4-a716-446655440001';
const OTHER_USER_ID = '550e8400-e29b-41d4-a716-446655440002';
const ENTRY_ID = '550e8400-e29b-41d4-a716-446655440020';
const RECIPE_ID = '550e8400-e29b-41d4-a716-446655440010';
const MONDAY = new Date('2027-01-04T00:00:00.000Z');
const SUNDAY = new Date('2027-01-10T00:00:00.000Z');
const TUESDAY = new Date('2027-01-05T00:00:00.000Z');
const MONDAY_NOW = new Date('2027-01-04T09:00:00.000Z');

function makeEntryRecord(overrides?: Partial<MealPlanEntryRecord>): MealPlanEntryRecord {
  return {
    id: ENTRY_ID,
    userId: USER_ID,
    householdId: null,
    planDate: MONDAY,
    slot: MealSlot.breakfast,
    recipeId: RECIPE_ID,
    cookPortions: 1,
    eatPortions: 1,
    eatUnit: EatUnit.portion,
    eatingOut: false,
    customLabel: null,
    quickMacros: null,
    components: null,
    createdAt: MONDAY_NOW,
    updatedAt: MONDAY_NOW,
    recipe: {
      cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
      unitConversions: { gramsPerPortion: 250 },
    },
    ...overrides,
  };
}

function setup() {
  const entryMocks = { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), deleteMany: vi.fn() };
  const recipeMocks = { findFirst: vi.fn() };
  const txEntryMocks = { findMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn() };
  const tx = { mealPlanEntry: txEntryMocks };
  const prisma = {
    mealPlanEntry: entryMocks,
    recipe: recipeMocks,
    $transaction: vi.fn((callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
  };
  const service = new MealPlansService(prisma as never);
  return { service, entryMocks, recipeMocks, txEntryMocks };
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

  it('should reject compound and quick entry shapes until Slice 4B/4C without touching the database', async () => {
    const { service, entryMocks, recipeMocks } = setup();

    const componentsRejection = service.create(USER_ID, {
      planDate: '2027-01-04',
      slot: 'breakfast',
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
      components: [
        {
          id: 'comp-1',
          label: 'Oats',
          eatGrams: 100,
          stepGrams: 25,
          recipeId: RECIPE_ID,
        },
      ],
    });
    await expect(componentsRejection).rejects.toThrow(BadRequestException);

    const quickRejection = service.create(USER_ID, {
      planDate: '2027-01-04',
      slot: 'breakfast',
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
      quickMacros: { kcal: 250, proteinG: 10, carbsG: 30, fatG: 8 },
    });
    await expect(quickRejection).rejects.toThrow(BadRequestException);

    const saveProductRejection = service.create(USER_ID, {
      planDate: '2027-01-04',
      slot: 'breakfast',
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: true,
      customLabel: 'Coffee',
    });
    await expect(saveProductRejection).rejects.toThrow(BadRequestException);

    expect(entryMocks.create).not.toHaveBeenCalled();
    expect(recipeMocks.findFirst).not.toHaveBeenCalled();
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
});
