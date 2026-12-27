import { expect, test } from './helpers/e2e-fixtures';
import { createPlannerRecipe, listMealPlanWeek, plannerRecipePayload } from './helpers/meal-plan.api';
import { MealPlanPage } from './helpers/meal-plan.page';
import { isoWeekStartString, todayLocalString } from './helpers/meal-plan-dates';
import { MealPlanSuggestionsPage } from './helpers/meal-plan-suggestions.page';

test.describe('Kajet Slice 5C - Empty-slot Suggest prioritizes defaultSlots, Shuffles, and picks into the slot', () => {
  test('should prioritize the slot match, reshuffle on Shuffle, and add the picked Recipe to the slot', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    // Seed before the planner loads so the day view's recipe map already knows the recipes.
    await createPlannerRecipe(page, plannerRecipePayload('Slot Morning Oats', { defaultSlots: ['breakfast'] }));
    await createPlannerRecipe(page, plannerRecipePayload('Slot Lunch Curry', { defaultSlots: ['lunch_dinner'] }));
    await createPlannerRecipe(page, plannerRecipePayload('Slot Snack Bar', { defaultSlots: ['snack_other'] }));

    const planner = new MealPlanPage(page);
    const suggestions = new MealPlanSuggestionsPage(page);
    await planner.goto();

    const firstSeed = suggestions.waitForSlotSuggestionSeed();
    await suggestions.openSlotSuggestions('breakfast');
    await expect(suggestions.swapSuggestDialog).toBeVisible();
    await expect(suggestions.swapSuggestRows).toHaveCount(3);
    expect(await firstSeed).toBe(0);

    // `defaultSlots` matches rank ahead of the fallback pool regardless of the seed.
    const orderBefore = await suggestions.suggestionRowTexts();
    expect(orderBefore[0]).toContain('Slot Morning Oats');

    // Shuffle re-requests with a fresh seed until the seeded tie-break reshuffles the list.
    const shuffledSeed = suggestions.waitForSlotSuggestionSeed();
    await expect
      .poll(
        async () => {
          await suggestions.shuffleSuggestions();
          return (await suggestions.suggestionRowTexts()).join('|');
        },
        { timeout: 30_000 }
      )
      .not.toBe(orderBefore.join('|'));
    expect(await shuffledSeed).toBe(1);

    await suggestions.suggestionRow('Slot Lunch Curry').click();

    await expect(planner.toastWith('to your plan')).toBeVisible();
    await expect(planner.dialog).toHaveCount(0);
    await expect(planner.slotSection('breakfast').getByTestId('meal-card-title')).toHaveText('Slot Lunch Curry');
    await expect(planner.cookValue(planner.mealCardByTitle('Slot Lunch Curry'))).toHaveText('2 portions');

    const today = todayLocalString();
    const entries = await listMealPlanWeek(page, isoWeekStartString(today));
    const breakfast = entries.find(entry => entry.planDate === today && entry.slot === 'breakfast');
    expect(breakfast?.cookPortions).toBe(2);
    expect(breakfast?.eatPortions).toBe(1);
  });
});
