import { BadRequestException, NotFoundException } from '@nestjs/common';

import { MealSlot, Prisma, RecipeOriginType } from '../../generated/prisma/client';
import { RecipesService } from './recipes.service';
import { FIXTURE_NOW, makeRecipeRecord, OWNER_ID, RECIPE_ID } from './test-fixtures';

describe('RecipesService', () => {
  const ownerId = OWNER_ID;
  const recipeId = RECIPE_ID;
  const now = FIXTURE_NOW;

  function setup() {
    const prisma = {
      recipe: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      mealPlanEntry: {
        updateMany: vi.fn(),
      },
      $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async (callback: (client: typeof prisma) => Promise<unknown>) =>
      callback(prisma)
    );
    const service = new RecipesService(prisma as never);
    return { service, prisma };
  }

  it('should list recipes scoped to ownerUserId and filter by slot, tag, and search', async () => {
    const { service, prisma } = setup();
    const oats = makeRecipeRecord('original');
    const soup = makeRecipeRecord('original', {
      id: '550e8400-e29b-41d4-a716-446655440011',
      title: 'Roasted Tomato Soup',
      defaultSlots: [MealSlot.lunch_dinner],
      tags: ['#vegetarian'],
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Plum tomatoes',
          quantity: 500,
          unit: 'g',
          aisle: 'produce',
          optional: false,
          isStaple: false,
        },
      ],
    });
    prisma.recipe.findMany.mockResolvedValueOnce([oats, soup]);

    const byIngredient = await service.list(ownerId, { search: 'tomato' });

    expect(prisma.recipe.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ownerUserId: ownerId },
      })
    );
    expect(byIngredient.map(r => r.id)).toEqual([soup.id]);

    prisma.recipe.findMany.mockResolvedValueOnce([oats]);
    const bySlotAndTag = await service.list(ownerId, { slot: 'breakfast', tag: '#FAMILY' });

    expect(prisma.recipe.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { ownerUserId: ownerId, defaultSlots: { has: MealSlot.breakfast } },
      })
    );
    expect(bySlotAndTag.map(r => r.id)).toEqual([oats.id]);
  });

  it('should get recipe by id for owner and throw NotFoundException when missing', async () => {
    const { service, prisma } = setup();
    prisma.recipe.findFirst.mockResolvedValueOnce(makeRecipeRecord('original'));

    const recipe = await service.getById(ownerId, recipeId);

    expect(prisma.recipe.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: recipeId, ownerUserId: ownerId },
      })
    );
    expect(recipe.id).toBe(recipeId);
    expect(recipe.createdAt).toBe(now.toISOString());

    prisma.recipe.findFirst.mockResolvedValueOnce(null);
    await expect(service.getById(ownerId, recipeId)).rejects.toThrow(NotFoundException);
  });

  it('should compute cachedPerPortionMacros on create and prefer perPortionMacrosOverride when supplied', async () => {
    const { service, prisma } = setup();
    const createdRecord = makeRecipeRecord('original');
    prisma.recipe.create.mockResolvedValueOnce(createdRecord);

    await service.create(ownerId, {
      title: 'Overnight Oats',
      sourceType: 'original',
      isPublic: false,
      defaultSlots: ['breakfast'],
      tags: ['#quick'],
      activeTimeMinutes: 5,
      totalTimeMinutes: 10,
      baseServings: 2,
      equipment: ['bowl'],
      unitConversions: { gramsPerPortion: 250 },
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Rolled oats',
          quantity: 100,
          unit: 'g',
          aisle: 'dry_goods',
          optional: false,
          isStaple: false,
          macrosPer100: { kcal: 380, proteinG: 13, carbsG: 66, fatG: 7 },
        },
        {
          id: 'ing-2',
          customName: 'Milk',
          quantity: 200,
          unit: 'ml',
          aisle: 'dairy',
          optional: false,
          isStaple: false,
          macrosPer100: { kcal: 50, proteinG: 3.3, carbsG: 4.8, fatG: 2 },
        },
      ],
      steps: [
        {
          id: 'step-1',
          order: 0,
          label: 'Mix base',
          stepText: 'Stir oats and milk in a bowl.',
          isBackground: false,
          ingredientIds: ['ing-1', 'ing-2'],
        },
      ],
    });

    expect(prisma.recipe.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ownerUserId: ownerId,
          cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
        }),
      })
    );

    const overrideMacros = { kcal: 310, proteinG: 12, carbsG: 40, fatG: 9 };
    prisma.recipe.create.mockResolvedValueOnce(
      makeRecipeRecord('original', {
        perPortionMacrosOverride: overrideMacros,
        cachedPerPortionMacros: overrideMacros,
      })
    );

    await service.create(ownerId, {
      title: 'Overnight Oats',
      sourceType: 'original',
      isPublic: false,
      defaultSlots: [],
      tags: [],
      activeTimeMinutes: 5,
      totalTimeMinutes: 10,
      baseServings: 2,
      equipment: [],
      unitConversions: {},
      perPortionMacrosOverride: overrideMacros,
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Rolled oats',
          quantity: 100,
          unit: 'g',
          aisle: 'dry_goods',
          optional: false,
          isStaple: false,
        },
      ],
      steps: [
        {
          id: 'step-1',
          order: 0,
          stepText: 'Soak oats.',
          isBackground: false,
          ingredientIds: ['ing-1'],
        },
      ],
    });

    expect(prisma.recipe.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          perPortionMacrosOverride: overrideMacros,
          cachedPerPortionMacros: overrideMacros,
        }),
      })
    );
  });

  it('should enforce ADR-0002 privacy guard on create and when flipping public original recipe to imported', async () => {
    const { service, prisma } = setup();

    const createRejection = service.create(ownerId, {
      title: 'Illegal Public Import',
      sourceType: 'imported',
      sourceUrl: 'https://example.com/recipe',
      isPublic: true,
      defaultSlots: [],
      tags: [],
      activeTimeMinutes: 5,
      totalTimeMinutes: 10,
      baseServings: 2,
      equipment: [],
      unitConversions: {},
      ingredients: [
        {
          id: 'ing-1',
          customName: 'Pasta',
          quantity: 100,
          unit: 'g',
          aisle: 'dry_goods',
          optional: false,
          isStaple: false,
        },
      ],
      steps: [
        {
          id: 'step-1',
          order: 0,
          stepText: 'Boil pasta.',
          isBackground: false,
          ingredientIds: ['ing-1'],
        },
      ],
    });
    await expect(createRejection).rejects.toThrow(BadRequestException);
    await expect(createRejection).rejects.toMatchObject({
      response: { code: 'IMPORTED_RECIPE_PRIVATE' },
    });

    prisma.recipe.findFirst.mockResolvedValueOnce(
      makeRecipeRecord('original', {
        sourceType: RecipeOriginType.original,
        isPublic: true,
      })
    );

    const updateRejection = service.update(ownerId, recipeId, {
      sourceType: 'imported',
    });
    await expect(updateRejection).rejects.toThrow(BadRequestException);
    await expect(updateRejection).rejects.toMatchObject({
      response: { code: 'IMPORTED_RECIPE_PRIVATE' },
    });

    expect(prisma.recipe.update).not.toHaveBeenCalled();
  });

  it('should reject updates that invert time totals or reference missing ingredients with coded errors', async () => {
    const { service, prisma } = setup();
    prisma.recipe.findFirst.mockResolvedValue(makeRecipeRecord('original'));

    const timeRejection = service.update(ownerId, recipeId, {
      activeTimeMinutes: 30,
      totalTimeMinutes: 10,
    });
    await expect(timeRejection).rejects.toThrow(BadRequestException);
    await expect(timeRejection).rejects.toMatchObject({
      response: { code: 'TOTAL_TIME_BELOW_ACTIVE' },
    });

    const referenceRejection = service.update(ownerId, recipeId, {
      steps: [
        {
          id: 'step-1',
          order: 0,
          stepText: 'Boil water.',
          isBackground: false,
          ingredientIds: ['ing-404'],
        },
      ],
    });
    await expect(referenceRejection).rejects.toThrow(BadRequestException);
    await expect(referenceRejection).rejects.toMatchObject({
      response: { code: 'STEP_INGREDIENT_MISSING' },
    });

    expect(prisma.recipe.update).not.toHaveBeenCalled();
  });

  it('should recompute cachedPerPortionMacros and persist DbNull when clearing nullable fields on update', async () => {
    const { service, prisma } = setup();
    const existing = makeRecipeRecord('original', {
      sourceType: RecipeOriginType.imported,
      perPortionMacrosOverride: { kcal: 500, proteinG: 20, carbsG: 50, fatG: 20 },
      cachedPerPortionMacros: { kcal: 500, proteinG: 20, carbsG: 50, fatG: 20 },
    });
    prisma.recipe.findFirst.mockResolvedValueOnce(existing);
    prisma.recipe.update.mockResolvedValueOnce(
      makeRecipeRecord('original', {
        defaultSlots: [],
        perPortionMacrosOverride: null,
        cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
      })
    );

    const updated = await service.update(ownerId, recipeId, {
      defaultSlots: [],
      perPortionMacrosOverride: null,
    });

    expect(prisma.recipe.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: recipeId },
        data: expect.objectContaining({
          defaultSlots: [],
          perPortionMacrosOverride: Prisma.DbNull,
          cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
        }),
      })
    );
    expect(updated.defaultSlots).toEqual([]);
    expect(updated.cachedPerPortionMacros).toEqual({ kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 });
  });

  it('should delete an owned recipe inside a transaction, preserving customLabel on referencing entries', async () => {
    const { service, prisma } = setup();
    prisma.recipe.findFirst.mockResolvedValueOnce({ id: recipeId, title: 'Overnight Oats' });
    prisma.mealPlanEntry.updateMany.mockResolvedValueOnce({ count: 1 });
    prisma.recipe.delete.mockResolvedValueOnce({ id: recipeId });

    await service.delete(ownerId, recipeId);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.mealPlanEntry.updateMany).toHaveBeenCalledWith({
      where: { recipeId, userId: ownerId },
      data: { customLabel: 'Overnight Oats' },
    });
    expect(prisma.mealPlanEntry.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.recipe.delete.mock.invocationCallOrder[0]
    );
    expect(prisma.recipe.delete).toHaveBeenCalledWith({ where: { id: recipeId } });

    prisma.recipe.findFirst.mockResolvedValueOnce(null);
    const missingRejection = service.delete(ownerId, recipeId);
    await expect(missingRejection).rejects.toThrow(NotFoundException);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
});
