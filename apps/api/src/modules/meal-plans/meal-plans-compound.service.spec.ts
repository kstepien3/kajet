import { BadRequestException } from '@nestjs/common';

import type { CompoundMealComponent } from '@kajet/shared-contracts';

import { Prisma } from '../../generated/prisma/client';
import { MealPlansService } from './meal-plans.service';
import {
  COMPOUND_COMPONENTS,
  ENTRY_ID,
  makeCompoundRecord,
  makeEntryRecord,
  OATS_RECIPE_ROW,
  OTHER_USER_ID,
  PRODUCT_ID,
  RECIPE_ID,
  TUESDAY,
  USER_ID,
} from './test-fixtures';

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

describe('MealPlansService compound entries', () => {
  it('should create a compound entry after validating every component reference is owned', async () => {
    const { service, entryMocks, recipeMocks, productMocks } = setup();
    recipeMocks.findMany.mockResolvedValue([OATS_RECIPE_ROW]);
    productMocks.findMany.mockResolvedValue([{ id: PRODUCT_ID }]);
    entryMocks.create.mockResolvedValueOnce(makeCompoundRecord());

    const created = await service.create(USER_ID, {
      planDate: '2027-01-04',
      slot: 'breakfast',
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
      components: COMPOUND_COMPONENTS,
    });

    expect(recipeMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: [RECIPE_ID] }, ownerUserId: USER_ID } })
    );
    expect(productMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: [PRODUCT_ID] }, ownerUserId: USER_ID } })
    );
    expect(entryMocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ recipeId: null, components: COMPOUND_COMPONENTS }),
      })
    );
    expect(created).toMatchObject({
      entryKind: 'compound',
      recipeId: null,
      components: COMPOUND_COMPONENTS,
      computedMacros: { kcal: 720, proteinG: 29.4, carbsG: 113.4, fatG: 16.5 },
    });
  });

  it('should reject a compound create when a component recipe reference is missing or foreign', async () => {
    const { service, entryMocks, recipeMocks, productMocks } = setup();
    recipeMocks.findMany.mockResolvedValue([]);

    const rejection = service.create(USER_ID, {
      planDate: '2027-01-04',
      slot: 'breakfast',
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
      components: [{ id: 'comp-1', label: 'Oats', eatGrams: 100, stepGrams: 25, recipeId: RECIPE_ID }],
    });
    await expect(rejection).rejects.toThrow('Recipe not found');
    expect(entryMocks.create).not.toHaveBeenCalled();
    expect(productMocks.findMany).not.toHaveBeenCalled();
  });

  it('should reject a compound create when a component product reference is missing or foreign', async () => {
    const { service, entryMocks, productMocks } = setup();
    productMocks.findMany.mockResolvedValue([]);

    const rejection = service.create(USER_ID, {
      planDate: '2027-01-04',
      slot: 'breakfast',
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
      components: [{ id: 'comp-1', label: 'Greek Yogurt', eatGrams: 100, stepGrams: 25, productId: PRODUCT_ID }],
    });
    await expect(rejection).rejects.toThrow('Product not found');
    expect(entryMocks.create).not.toHaveBeenCalled();
  });

  it('should replace components on update, re-validate references, and recompute macros', async () => {
    const { service, entryMocks, recipeMocks, productMocks } = setup();
    const updatedComponents: CompoundMealComponent[] = [
      { id: 'comp-oats', label: 'Overnight Oats', eatGrams: 125, stepGrams: 25, recipeId: RECIPE_ID },
      {
        id: 'comp-yogurt',
        label: 'Greek Yogurt',
        eatGrams: 200,
        stepGrams: 25,
        productId: PRODUCT_ID,
        macrosPer100g: { kcal: 50, proteinG: 3.3, carbsG: 4.8, fatG: 2 },
      },
    ];
    entryMocks.findFirst.mockResolvedValueOnce(makeCompoundRecord());
    recipeMocks.findMany.mockResolvedValue([OATS_RECIPE_ROW]);
    productMocks.findMany.mockResolvedValue([{ id: PRODUCT_ID }]);
    entryMocks.update.mockResolvedValueOnce(makeCompoundRecord({ components: updatedComponents }));

    const updated = await service.update(USER_ID, ENTRY_ID, { components: updatedComponents });

    expect(entryMocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ENTRY_ID },
        data: expect.objectContaining({ components: updatedComponents }),
      })
    );
    expect(updated.computedMacros).toEqual({ kcal: 220, proteinG: 11.5, carbsG: 28.5, fatG: 6.8 });
  });

  it('should reject an update that would mix two entry shapes (strict XOR against the stored shape)', async () => {
    const { service, entryMocks, recipeMocks } = setup();
    entryMocks.findFirst.mockResolvedValueOnce(makeEntryRecord());

    const ontoRecipe = service.update(USER_ID, ENTRY_ID, {
      components: [
        {
          id: 'comp-1',
          label: 'Honey',
          eatGrams: 30,
          stepGrams: 25,
          macrosPer100g: { kcal: 304, proteinG: 0.3, carbsG: 82.4, fatG: 0 },
        },
      ],
    });
    await expect(ontoRecipe).rejects.toThrow(BadRequestException);

    entryMocks.findFirst.mockResolvedValueOnce(makeCompoundRecord());
    recipeMocks.findFirst.mockResolvedValueOnce({ id: RECIPE_ID });
    const ontoCompound = service.update(USER_ID, ENTRY_ID, { recipeId: RECIPE_ID });
    await expect(ontoCompound).rejects.toThrow(BadRequestException);

    expect(entryMocks.update).not.toHaveBeenCalled();
  });

  it('should reject clearing components without a custom label and persist SQL NULL with one', async () => {
    const { service, entryMocks } = setup();
    entryMocks.findFirst.mockResolvedValueOnce(makeCompoundRecord());

    const unlabeled = service.update(USER_ID, ENTRY_ID, { components: null });
    await expect(unlabeled).rejects.toThrow(BadRequestException);
    expect(entryMocks.update).not.toHaveBeenCalled();

    entryMocks.findFirst.mockResolvedValueOnce(makeCompoundRecord());
    entryMocks.update.mockResolvedValueOnce(
      makeEntryRecord({ recipeId: null, recipe: null, components: null, customLabel: 'Sunday leftovers' })
    );
    const cleared = await service.update(USER_ID, ENTRY_ID, {
      components: null,
      customLabel: 'Sunday leftovers',
    });

    expect(entryMocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ components: Prisma.DbNull, customLabel: 'Sunday leftovers' }),
      })
    );
    expect(cleared).toMatchObject({ entryKind: 'recipe', components: null, computedMacros: null });
  });

  it('should zero computedMacros when a compound entry is flagged eatingOut', async () => {
    const { service, entryMocks, recipeMocks } = setup();
    entryMocks.findFirst.mockResolvedValueOnce(makeCompoundRecord());
    recipeMocks.findMany.mockResolvedValue([OATS_RECIPE_ROW]);
    entryMocks.update.mockResolvedValueOnce(makeCompoundRecord({ eatingOut: true }));

    const updated = await service.update(USER_ID, ENTRY_ID, { eatingOut: true });

    expect(updated.computedMacros).toEqual({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 });
  });

  it('should clone compound components on repeat-day and keep summed computedMacros', async () => {
    const { service, entryMocks, recipeMocks, productMocks, txEntryMocks } = setup();
    txEntryMocks.findMany.mockResolvedValueOnce([makeCompoundRecord()]);
    recipeMocks.findMany.mockResolvedValue([OATS_RECIPE_ROW]);
    productMocks.findMany.mockResolvedValue([{ id: PRODUCT_ID, ownerUserId: USER_ID }]);
    txEntryMocks.createMany.mockResolvedValueOnce({ count: 1 });
    entryMocks.findMany.mockResolvedValueOnce([makeCompoundRecord({ planDate: TUESDAY })]);

    const repeated = await service.repeatDay(USER_ID, {
      sourceDate: '2027-01-04',
      targetDate: '2027-01-05',
      mode: 'append',
    });

    expect(txEntryMocks.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: [expect.objectContaining({ components: COMPOUND_COMPONENTS })] })
    );
    expect(repeated).toHaveLength(1);
    expect(repeated[0]).toMatchObject({
      planDate: '2027-01-05',
      entryKind: 'compound',
      computedMacros: { kcal: 720, proteinG: 29.4, carbsG: 113.4, fatG: 16.5 },
    });
  });

  it('should reject repeat-day when a cloned component references another member recipe or product', async () => {
    const { service, entryMocks, recipeMocks, txEntryMocks } = setup();
    txEntryMocks.findMany.mockResolvedValue([makeCompoundRecord()]);

    recipeMocks.findMany.mockResolvedValueOnce([{ ...OATS_RECIPE_ROW, ownerUserId: OTHER_USER_ID }]);
    await expect(
      service.repeatDay(USER_ID, { sourceDate: '2027-01-04', targetDate: '2027-01-05', mode: 'append' })
    ).rejects.toThrow('Recipe not found');
    expect(txEntryMocks.createMany).not.toHaveBeenCalled();

    const fresh = setup();
    fresh.txEntryMocks.findMany.mockResolvedValue([makeCompoundRecord()]);
    fresh.recipeMocks.findMany.mockResolvedValue([OATS_RECIPE_ROW]);
    fresh.productMocks.findMany.mockResolvedValueOnce([{ id: PRODUCT_ID, ownerUserId: OTHER_USER_ID }]);
    await expect(
      fresh.service.repeatDay(USER_ID, { sourceDate: '2027-01-04', targetDate: '2027-01-05', mode: 'append' })
    ).rejects.toThrow('Product not found');
    expect(fresh.txEntryMocks.createMany).not.toHaveBeenCalled();
    expect(entryMocks.findMany).not.toHaveBeenCalled();
  });

  it('should tolerate deleted component references when cloning, summing only stored macros', async () => {
    const { service, entryMocks, recipeMocks, productMocks, txEntryMocks } = setup();
    txEntryMocks.findMany.mockResolvedValue([makeCompoundRecord()]);
    recipeMocks.findMany.mockResolvedValue([]);
    productMocks.findMany.mockResolvedValue([]);
    txEntryMocks.createMany.mockResolvedValueOnce({ count: 1 });
    entryMocks.findMany.mockResolvedValueOnce([makeCompoundRecord({ planDate: TUESDAY })]);

    const repeated = await service.repeatDay(USER_ID, {
      sourceDate: '2027-01-04',
      targetDate: '2027-01-05',
      mode: 'append',
    });

    expect(txEntryMocks.createMany).toHaveBeenCalledTimes(1);
    expect(repeated[0]?.computedMacros).toEqual({ kcal: 480, proteinG: 19.6, carbsG: 75.6, fatG: 11 });
  });

  it('should yield null computedMacros when no component of a listed entry resolves to macros', async () => {
    const { service, entryMocks, recipeMocks } = setup();
    entryMocks.findMany.mockResolvedValueOnce([
      makeCompoundRecord({
        components: [
          { id: 'comp-1', label: 'Mystery Stew', eatGrams: 100, recipeId: RECIPE_ID },
          { id: 'comp-2', label: 'Plain Rice', eatGrams: 100, productId: PRODUCT_ID },
        ],
      }),
    ]);
    recipeMocks.findMany.mockResolvedValue([
      { id: RECIPE_ID, cachedPerPortionMacros: null, unitConversions: { gramsPerPortion: 250 } },
    ]);

    const [entry] = await service.listWeek(USER_ID, { weekStart: '2027-01-04' });

    expect(entry?.computedMacros).toBeNull();
  });

  it('should fall back to stored component macros when the referenced recipe was deleted', async () => {
    const { service, entryMocks, recipeMocks } = setup();
    entryMocks.findMany.mockResolvedValueOnce([
      makeCompoundRecord({
        components: [
          {
            id: 'comp-oats',
            label: 'Overnight Oats',
            eatGrams: 250,
            recipeId: RECIPE_ID,
            macrosPer100g: { kcal: 96, proteinG: 3.92, carbsG: 15.12, fatG: 2.2 },
          },
        ],
      }),
    ]);
    recipeMocks.findMany.mockResolvedValue([]);

    const [entry] = await service.listWeek(USER_ID, { weekStart: '2027-01-04' });

    expect(entry?.computedMacros).toEqual({ kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 });
  });

  it('should prefer live recipe macros over a stale component snapshot', async () => {
    const { service, entryMocks, recipeMocks } = setup();
    entryMocks.findMany.mockResolvedValueOnce([
      makeCompoundRecord({
        components: [
          {
            id: 'comp-oats',
            label: 'Overnight Oats',
            eatGrams: 250,
            recipeId: RECIPE_ID,
            macrosPer100g: { kcal: 1, proteinG: 1, carbsG: 1, fatG: 1 },
          },
        ],
      }),
    ]);
    recipeMocks.findMany.mockResolvedValue([OATS_RECIPE_ROW]);

    const [entry] = await service.listWeek(USER_ID, { weekStart: '2027-01-04' });

    expect(entry?.computedMacros).toEqual({ kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 });
  });
});
