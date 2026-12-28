import type { CreateRecipeInput, UpdateRecipeInput } from '@kajet/shared-contracts';

import { RecipesService } from './recipes.service';
import { makeRecipeRecord, OWNER_ID, RECIPE_ID } from './test-fixtures';

const HOUSEHOLD_ID = '550e8400-e29b-41d4-a716-446655440050';
const OIL_PRODUCT_ID = '550e8400-e29b-41d4-a716-446655440030';

function setup() {
  const prisma = {
    recipe: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    mealPlanEntry: { updateMany: vi.fn() },
    user: { findUnique: vi.fn() },
    product: { findMany: vi.fn() },
    pantryStaple: { findMany: vi.fn(), create: vi.fn() },
    $transaction: vi.fn(),
  };
  prisma.user.findUnique.mockResolvedValue({ activeHouseholdId: HOUSEHOLD_ID });
  prisma.product.findMany.mockResolvedValue([]);
  prisma.pantryStaple.findMany.mockResolvedValue([]);
  prisma.pantryStaple.create.mockResolvedValue({});

  const service = new RecipesService(prisma as never);
  return { service, prisma, userMocks: prisma.user, productMocks: prisma.product, stapleMocks: prisma.pantryStaple };
}

function createInput(ingredients: readonly unknown[]): CreateRecipeInput {
  return {
    title: 'Weeknight Pasta',
    sourceType: 'original',
    isPublic: false,
    defaultSlots: [],
    tags: [],
    activeTimeMinutes: 10,
    totalTimeMinutes: 20,
    baseServings: 2,
    equipment: [],
    unitConversions: {},
    ingredients: ingredients as CreateRecipeInput['ingredients'],
    steps: [{ id: 'step-1', order: 0, stepText: 'Boil water.', isBackground: false, ingredientIds: [] }],
  };
}

function updateInput(ingredients: readonly unknown[]): UpdateRecipeInput {
  return { ingredients: ingredients as UpdateRecipeInput['ingredients'] };
}

const OIL_STAPLE = {
  id: 'ing-oil',
  customName: 'Olive oil',
  productId: OIL_PRODUCT_ID,
  quantity: 2,
  unit: 'tbsp',
  aisle: 'produce',
  isStaple: true,
};

const SALT_STAPLE = {
  id: 'ing-salt',
  customName: '  Sea salt ',
  quantity: 5,
  unit: 'g',
  aisle: 'spices',
  isStaple: true,
};

const FLOUR = {
  id: 'ing-flour',
  customName: 'Type 500 flour',
  quantity: 300,
  unit: 'g',
  aisle: 'dry_goods',
  isStaple: false,
};

describe('RecipesService isStaple auto-seed', () => {
  it('should seed missing Household staples for isStaple ingredients on create', async () => {
    const { service, prisma, productMocks, stapleMocks } = setup();
    productMocks.findMany.mockResolvedValue([{ id: OIL_PRODUCT_ID, name: 'Olive Oil-extra virgin' }]);
    prisma.recipe.create.mockResolvedValueOnce(makeRecipeRecord('original'));

    await service.create(OWNER_ID, createInput([OIL_STAPLE, SALT_STAPLE, FLOUR]));

    expect(stapleMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { householdId: HOUSEHOLD_ID } })
    );
    expect(stapleMocks.create).toHaveBeenCalledTimes(2);
    expect(stapleMocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          householdId: HOUSEHOLD_ID,
          name: 'Olive oil',
          productId: OIL_PRODUCT_ID,
          aisle: 'produce',
        }),
      })
    );
    expect(stapleMocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          householdId: HOUSEHOLD_ID,
          name: '  Sea salt ',
          aisle: 'spices',
          productId: null,
        }),
      })
    );
  });

  it('should skip staples already present by productId or trimmed lowercase name, never overwriting them', async () => {
    const { service, prisma, productMocks, stapleMocks } = setup();
    productMocks.findMany.mockResolvedValue([{ id: OIL_PRODUCT_ID, name: 'Olive oil' }]);
    stapleMocks.findMany.mockResolvedValue([
      { name: 'olive OIL', productId: OIL_PRODUCT_ID },
      { name: 'sea salt', productId: null },
    ]);
    prisma.recipe.create.mockResolvedValueOnce(makeRecipeRecord('original'));

    await service.create(OWNER_ID, createInput([OIL_STAPLE, SALT_STAPLE]));

    expect(stapleMocks.create).not.toHaveBeenCalled();
  });

  it('should not touch staple storage when no ingredient is flagged or the caller has no active Household', async () => {
    const { service, prisma, userMocks, stapleMocks } = setup();
    prisma.recipe.create.mockResolvedValue(makeRecipeRecord('original'));

    await service.create(OWNER_ID, createInput([FLOUR]));
    expect(userMocks.findUnique).not.toHaveBeenCalled();
    expect(stapleMocks.findMany).not.toHaveBeenCalled();

    userMocks.findUnique.mockResolvedValue({ activeHouseholdId: null });
    await service.create(OWNER_ID, createInput([SALT_STAPLE]));
    expect(stapleMocks.findMany).not.toHaveBeenCalled();
    expect(stapleMocks.create).not.toHaveBeenCalled();
  });

  it('should resolve product-only staple names among own and catalog products and skip dangling references', async () => {
    const { service, prisma, productMocks, stapleMocks } = setup();
    productMocks.findMany.mockResolvedValue([{ id: OIL_PRODUCT_ID, name: 'Sunflower oil' }]);
    prisma.recipe.create.mockResolvedValue(makeRecipeRecord('original'));

    await service.create(
      OWNER_ID,
      createInput([
        { id: 'ing-a', productId: OIL_PRODUCT_ID, quantity: 1, unit: 'tbsp', aisle: 'produce', isStaple: true },
        {
          id: 'ing-b',
          productId: '550e8400-e29b-41d4-a716-446655440031',
          quantity: 1,
          unit: 'pcs',
          aisle: 'produce',
          isStaple: true,
        },
      ])
    );

    expect(productMocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: { in: [OIL_PRODUCT_ID, '550e8400-e29b-41d4-a716-446655440031'] },
          OR: [{ ownerUserId: OWNER_ID }, { ownerUserId: null }],
        },
      })
    );
    expect(stapleMocks.create).toHaveBeenCalledTimes(1);
    expect(stapleMocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ name: 'Sunflower oil', productId: OIL_PRODUCT_ID }) })
    );
  });

  it('should seed idempotently on update with ingredients and stay out of updates without them', async () => {
    const { service, prisma, stapleMocks } = setup();
    prisma.recipe.findFirst.mockResolvedValue(makeRecipeRecord('original'));
    prisma.recipe.update.mockResolvedValue(makeRecipeRecord('original'));

    await service.update(OWNER_ID, RECIPE_ID, { title: 'Renamed' });
    expect(stapleMocks.create).not.toHaveBeenCalled();

    await service.update(
      OWNER_ID,
      RECIPE_ID,
      updateInput([
        { ...SALT_STAPLE, id: 'ing-1' },
        { ...FLOUR, id: 'ing-2' },
      ])
    );
    expect(stapleMocks.create).toHaveBeenCalledTimes(1);
    expect(stapleMocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ householdId: HOUSEHOLD_ID, name: '  Sea salt ' }) })
    );
  });
});
