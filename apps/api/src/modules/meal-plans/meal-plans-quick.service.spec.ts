import { BadRequestException } from '@nestjs/common';

import type { CreateMealPlanEntryInput } from '@kajet/shared-contracts';

import { IngredientUnit, MealSlot, ProductSource, SupermarketAisle } from '../../generated/prisma/client';
import { MealPlansService } from './meal-plans.service';
import { ENTRY_ID, makeEntryRecord, makeQuickRecord, QUICK_MACROS, USER_ID } from './test-fixtures';

function setup() {
  const entryMocks = { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() };
  const txEntryMocks = { create: vi.fn() };
  const txProductMocks = { create: vi.fn() };
  const userMocks = { findUnique: vi.fn() };
  const tx = { mealPlanEntry: txEntryMocks, product: txProductMocks };
  const prisma = {
    mealPlanEntry: entryMocks,
    product: { findMany: vi.fn() },
    user: userMocks,
    $transaction: vi.fn((callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
  };
  const service = new MealPlansService(prisma as never);
  return { service, entryMocks, txEntryMocks, txProductMocks, userMocks };
}

function quickCreateInput(overrides: Partial<CreateMealPlanEntryInput>): CreateMealPlanEntryInput {
  return {
    planDate: '2027-01-04',
    slot: 'snack_other',
    cookPortions: 1,
    eatPortions: 1,
    eatUnit: 'portion',
    eatingOut: false,
    saveQuickAsProduct: false,
    ...overrides,
  };
}

describe('MealPlansService Quick Kcal entries', () => {
  it('should create a Quick Kcal entry persisting its quickMacros snapshot and exposing it as computedMacros', async () => {
    const { service, entryMocks, txEntryMocks, txProductMocks } = setup();
    entryMocks.create.mockResolvedValueOnce(makeQuickRecord());

    const created = await service.create(
      USER_ID,
      quickCreateInput({ saveQuickAsProduct: false, customLabel: 'Protein bar', quickMacros: QUICK_MACROS })
    );

    expect(entryMocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          slot: MealSlot.snack_other,
          recipeId: null,
          customLabel: 'Protein bar',
          quickMacros: QUICK_MACROS,
        }),
      })
    );
    expect(txEntryMocks.create).not.toHaveBeenCalled();
    expect(txProductMocks.create).not.toHaveBeenCalled();
    expect(created).toMatchObject({ entryKind: 'quick', quickMacros: QUICK_MACROS, computedMacros: QUICK_MACROS });
  });

  it('should atomically snapshot saveQuickAsProduct macros into a personal Product inside one transaction', async () => {
    const { service, txEntryMocks, txProductMocks } = setup();
    txProductMocks.create.mockResolvedValueOnce({ id: '550e8400-e29b-41d4-a716-446655440031' });
    txEntryMocks.create.mockResolvedValueOnce(makeQuickRecord({ customLabel: 'Drożdżówka' }));

    const created = await service.create(
      USER_ID,
      quickCreateInput({ saveQuickAsProduct: true, customLabel: 'Drożdżówka', quickMacros: QUICK_MACROS })
    );

    expect(txProductMocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          source: ProductSource.personal,
          ownerUserId: USER_ID,
          name: 'Drożdżówka',
          brand: null,
          aisle: SupermarketAisle.other,
          defaultUnit: IngredientUnit.pcs,
          gramsPerPiece: 100,
          kcalPer100: QUICK_MACROS.kcal,
          proteinPer100: QUICK_MACROS.proteinG,
          carbsPer100: QUICK_MACROS.carbsG,
          fatPer100: QUICK_MACROS.fatG,
        },
      })
    );
    expect(txEntryMocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          slot: MealSlot.snack_other,
          recipeId: null,
          customLabel: 'Drożdżówka',
          quickMacros: QUICK_MACROS,
        }),
      })
    );
    expect(txProductMocks.create.mock.invocationCallOrder[0]).toBeLessThan(
      txEntryMocks.create.mock.invocationCallOrder[0]
    );
    expect(created).toMatchObject({ entryKind: 'quick', computedMacros: QUICK_MACROS });
  });

  it('should reject saveQuickAsProduct without quickMacros or without a label before any write', async () => {
    const { service, txEntryMocks, txProductMocks } = setup();

    const noMacros = service.create(USER_ID, quickCreateInput({ saveQuickAsProduct: true, customLabel: 'Drożdżówka' }));
    await expect(noMacros).rejects.toThrow(BadRequestException);

    const noLabel = service.create(USER_ID, quickCreateInput({ saveQuickAsProduct: true, quickMacros: QUICK_MACROS }));
    await expect(noLabel).rejects.toThrow(BadRequestException);

    expect(txEntryMocks.create).not.toHaveBeenCalled();
    expect(txProductMocks.create).not.toHaveBeenCalled();
  });

  it('should propagate an entry write failure out of the saveQuickAsProduct transaction', async () => {
    const { service, txEntryMocks, txProductMocks } = setup();
    txProductMocks.create.mockResolvedValueOnce({ id: '550e8400-e29b-41d4-a716-446655440031' });
    txEntryMocks.create.mockRejectedValueOnce(new Error('database write failed'));

    const rejected = service.create(
      USER_ID,
      quickCreateInput({ saveQuickAsProduct: true, customLabel: 'Drożdżówka', quickMacros: QUICK_MACROS })
    );

    await expect(rejected).rejects.toThrow('database write failed');
    expect(txProductMocks.create).toHaveBeenCalledTimes(1);
  });

  it('should reject saveQuickAsProduct on update and keep the quick shape XOR-safe', async () => {
    const { service, entryMocks } = setup();

    entryMocks.findFirst.mockResolvedValueOnce(makeQuickRecord());
    const saveRejection = service.update(USER_ID, ENTRY_ID, { saveQuickAsProduct: true });
    await expect(saveRejection).rejects.toThrow(BadRequestException);
    expect(entryMocks.update).not.toHaveBeenCalled();

    entryMocks.findFirst.mockResolvedValueOnce(makeQuickRecord());
    entryMocks.update.mockResolvedValueOnce(
      makeQuickRecord({ quickMacros: { kcal: 300, proteinG: 12, carbsG: 32, fatG: 9 } })
    );
    const updated = await service.update(USER_ID, ENTRY_ID, {
      quickMacros: { kcal: 300, proteinG: 12, carbsG: 32, fatG: 9 },
    });
    expect(entryMocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ENTRY_ID },
        data: expect.objectContaining({ quickMacros: { kcal: 300, proteinG: 12, carbsG: 32, fatG: 9 } }),
      })
    );
    expect(updated).toMatchObject({
      entryKind: 'quick',
      computedMacros: { kcal: 300, proteinG: 12, carbsG: 32, fatG: 9 },
    });

    entryMocks.findFirst.mockResolvedValueOnce(makeEntryRecord());
    const mixedRejection = service.update(USER_ID, ENTRY_ID, { quickMacros: QUICK_MACROS });
    await expect(mixedRejection).rejects.toThrow(BadRequestException);
    expect(entryMocks.update).toHaveBeenCalledTimes(1);
  });
});
