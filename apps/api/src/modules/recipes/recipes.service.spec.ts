import { BadRequestException, NotFoundException } from '@nestjs/common';

import { EquipmentType, MealSlot, Prisma, RecipeOriginType, RecipeSourcePlatform } from '../../generated/prisma/client';
import { RecipesService } from './recipes.service';

describe('RecipesService', () => {
  const ownerId = '550e8400-e29b-41d4-a716-446655440001';
  const recipeId = '550e8400-e29b-41d4-a716-446655440010';
  const now = new Date('2026-12-06T12:00:00.000Z');

  function makeRecipeRecord(overrides?: Record<string, unknown>) {
    return {
      id: recipeId,
      ownerUserId: ownerId,
      householdId: null,
      title: 'Overnight Oats',
      sourceType: RecipeOriginType.original,
      sourceUrl: null,
      sourcePlatform: null,
      sourceName: null,
      sourceAuthor: 'Grandma',
      isPublic: false,
      defaultSlot: MealSlot.breakfast,
      imageUrl: null,
      emoji: '🥣',
      bgTint: '#F4F0E8',
      tags: ['#quick', '#family'],
      activeTimeMinutes: 5,
      totalTimeMinutes: 10,
      baseServings: 2,
      equipment: [EquipmentType.bowl],
      familyNote: 'Add berries right before serving.',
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
          instruction: 'Stir oats and milk in a bowl.',
          isBackground: false,
          ingredientIds: ['ing-1', 'ing-2'],
        },
      ],
      perPortionMacrosOverride: null,
      cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
  }

  function setup() {
    const prisma = {
      recipe: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    };
    const service = new RecipesService(prisma as never);
    return { service, prisma };
  }

  it('should list recipes scoped to ownerUserId and filter by slot, tag, and search', async () => {
    const { service, prisma } = setup();
    const oats = makeRecipeRecord();
    const soup = makeRecipeRecord({
      id: '550e8400-e29b-41d4-a716-446655440011',
      title: 'Roasted Tomato Soup',
      defaultSlot: MealSlot.lunch_dinner,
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
        where: { ownerUserId: ownerId, defaultSlot: MealSlot.breakfast },
      })
    );
    expect(bySlotAndTag.map(r => r.id)).toEqual([oats.id]);
  });

  it('should get recipe by id for owner and throw NotFoundException when missing', async () => {
    const { service, prisma } = setup();
    prisma.recipe.findFirst.mockResolvedValueOnce(makeRecipeRecord());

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
    const createdRecord = makeRecipeRecord();
    prisma.recipe.create.mockResolvedValueOnce(createdRecord);

    await service.create(ownerId, {
      title: 'Overnight Oats',
      sourceType: 'original',
      isPublic: false,
      defaultSlot: 'breakfast',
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
          instruction: 'Stir oats and milk in a bowl.',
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
      makeRecipeRecord({
        perPortionMacrosOverride: overrideMacros,
        cachedPerPortionMacros: overrideMacros,
      })
    );

    await service.create(ownerId, {
      title: 'Overnight Oats',
      sourceType: 'original',
      isPublic: false,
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
          instruction: 'Soak oats.',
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

    await expect(
      service.create(ownerId, {
        title: 'Illegal Public Import',
        sourceType: 'imported',
        sourcePlatform: 'blog',
        sourceUrl: 'https://example.com/recipe',
        isPublic: true,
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
            instruction: 'Boil pasta.',
            isBackground: false,
            ingredientIds: ['ing-1'],
          },
        ],
      })
    ).rejects.toThrow(BadRequestException);

    prisma.recipe.findFirst.mockResolvedValueOnce(
      makeRecipeRecord({
        sourceType: RecipeOriginType.original,
        isPublic: true,
      })
    );

    await expect(
      service.update(ownerId, recipeId, {
        sourceType: 'imported',
        sourcePlatform: 'youtube',
      })
    ).rejects.toThrow(BadRequestException);

    expect(prisma.recipe.update).not.toHaveBeenCalled();
  });

  it('should recompute cachedPerPortionMacros and persist DbNull when clearing nullable fields on update', async () => {
    const { service, prisma } = setup();
    const existing = makeRecipeRecord({
      sourceType: RecipeOriginType.imported,
      sourcePlatform: RecipeSourcePlatform.blog,
      perPortionMacrosOverride: { kcal: 500, proteinG: 20, carbsG: 50, fatG: 20 },
      cachedPerPortionMacros: { kcal: 500, proteinG: 20, carbsG: 50, fatG: 20 },
    });
    prisma.recipe.findFirst.mockResolvedValueOnce(existing);
    prisma.recipe.update.mockResolvedValueOnce(
      makeRecipeRecord({
        defaultSlot: null,
        perPortionMacrosOverride: null,
        cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
      })
    );

    const updated = await service.update(ownerId, recipeId, {
      defaultSlot: null,
      perPortionMacrosOverride: null,
    });

    expect(prisma.recipe.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: recipeId },
        data: expect.objectContaining({
          defaultSlot: null,
          perPortionMacrosOverride: Prisma.DbNull,
          cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
        }),
      })
    );
    expect(updated.defaultSlot).toBeNull();
    expect(updated.cachedPerPortionMacros).toEqual({ kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 });
  });

  it('should delete an owned recipe and throw NotFoundException when missing', async () => {
    const { service, prisma } = setup();
    prisma.recipe.findFirst.mockResolvedValueOnce({ id: recipeId });
    prisma.recipe.delete.mockResolvedValueOnce({ id: recipeId });

    await service.delete(ownerId, recipeId);

    expect(prisma.recipe.delete).toHaveBeenCalledWith({ where: { id: recipeId } });

    prisma.recipe.findFirst.mockResolvedValueOnce(null);
    await expect(service.delete(ownerId, recipeId)).rejects.toThrow(NotFoundException);
  });
});
