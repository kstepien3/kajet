import { MealSlot } from '../../generated/prisma/client';
import { MealPlansSuggestionsService } from './meal-plans-suggestions.service';

const USER_ID = '550e8400-e29b-41d4-a716-446655440001';
const HOUSEHOLD_ID = '550e8400-e29b-41d4-a716-446655440050';
const RECIPE_ID = '550e8400-e29b-41d4-a716-446655440010';
const MONDAY = new Date('2027-01-04T00:00:00.000Z');

function setup() {
  const txRecipeMocks = { findMany: vi.fn() };
  const txEntryMocks = { deleteMany: vi.fn(), findMany: vi.fn(), createMany: vi.fn() };
  const tx = { recipe: txRecipeMocks, mealPlanEntry: txEntryMocks };
  const prisma = {
    user: { findUnique: vi.fn() },
    recipe: { findMany: vi.fn() },
    mealPlanEntry: { findMany: vi.fn() },
    $transaction: vi.fn((callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
  };
  prisma.user.findUnique.mockResolvedValue({ activeHouseholdId: HOUSEHOLD_ID });
  prisma.mealPlanEntry.findMany.mockResolvedValue([]);

  const service = new MealPlansSuggestionsService(prisma as never);
  return { service, prisma, userMocks: prisma.user, txRecipeMocks, txEntryMocks };
}

describe('MealPlansSuggestionsService applySuggestedDay', () => {
  it('should persist applied picks into the caller active Household', async () => {
    const { service, txRecipeMocks, txEntryMocks, userMocks } = setup();
    txRecipeMocks.findMany.mockResolvedValue([{ id: RECIPE_ID, baseServings: 2 }]);
    txEntryMocks.createMany.mockResolvedValue({ count: 1 });

    await service.applySuggestedDay(USER_ID, {
      planDate: '2027-01-04',
      mode: 'replace',
      picks: [{ slot: 'breakfast', recipeId: RECIPE_ID }],
    });

    expect(userMocks.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: USER_ID }, select: { activeHouseholdId: true } })
    );
    expect(txEntryMocks.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            userId: USER_ID,
            householdId: HOUSEHOLD_ID,
            planDate: MONDAY,
            slot: MealSlot.breakfast,
            recipeId: RECIPE_ID,
          }),
        ],
      })
    );
  });

  it('should keep applying picks with a null household when the caller has no active Household', async () => {
    const { service, prisma, txRecipeMocks, txEntryMocks } = setup();
    prisma.user.findUnique.mockResolvedValue({ activeHouseholdId: null });
    txRecipeMocks.findMany.mockResolvedValue([{ id: RECIPE_ID, baseServings: 2 }]);
    txEntryMocks.findMany.mockResolvedValue([]);
    txEntryMocks.createMany.mockResolvedValue({ count: 1 });

    await service.applySuggestedDay(USER_ID, {
      planDate: '2027-01-04',
      mode: 'fill_empty',
      picks: [{ slot: 'supper', recipeId: RECIPE_ID }],
    });

    expect(txEntryMocks.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: [expect.objectContaining({ householdId: null })] })
    );
  });
});
