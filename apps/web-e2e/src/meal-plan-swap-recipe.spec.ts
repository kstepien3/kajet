import { expect, test } from './helpers/e2e-fixtures';
import {
  createMealPlanEntry,
  createPlannerRecipe,
  listMealPlanWeek,
  plannerRecipePayload,
  startInMacroMode,
} from './helpers/meal-plan.api';
import { MealPlanPage } from './helpers/meal-plan.page';
import { isoWeekStartString, todayLocalString } from './helpers/meal-plan-dates';
import { MealPlanSuggestionsPage } from './helpers/meal-plan-suggestions.page';

test.describe('Kajet Slice 5C - Recipe Swap preserves Cook Portions, resets Eat Portions, clears Eating Out', () => {
  test('should preserve Cook Portions and reset Eat Portions to 1 portion when swapping a Recipe', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const originalRecipe = await createPlannerRecipe(
      page,
      plannerRecipePayload('Swap Original', { defaultSlots: ['breakfast'] })
    );
    await createPlannerRecipe(page, plannerRecipePayload('Swap Replacement', { defaultSlots: ['breakfast'] }));

    const planner = new MealPlanPage(page);
    const suggestions = new MealPlanSuggestionsPage(page);
    await planner.goto();

    const original = await createMealPlanEntry(page, {
      planDate: todayLocalString(),
      slot: 'breakfast',
      recipeId: originalRecipe.id,
      cookPortions: 3,
      eatPortions: 2,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    // The Eat Portions row is a Macro Mode surface, so the swap proof runs there.
    await startInMacroMode(page);
    const card = planner.mealCardByTitle('Swap Original');
    await expect(card).toBeVisible();
    await expect(planner.cookValue(card)).toHaveText('3 portions');
    await expect(planner.eatValue(card)).toHaveText('2 por.');

    await suggestions.openSwapFromCard(card, 'meal-card-swap');
    await expect(suggestions.swapSuggestCalloutTitle).toHaveText('Swap Original');
    await expect(suggestions.suggestionRow('Swap Replacement')).toBeVisible();
    await suggestions.suggestionRow('Swap Replacement').click();

    await expect(planner.toastWith('Swapped to')).toBeVisible();
    await expect(planner.dialog).toHaveCount(0);

    const swapped = planner.mealCardByTitle('Swap Replacement');
    await expect(swapped).toBeVisible();
    await expect(planner.cookValue(swapped)).toHaveText('3 portions');
    await expect(planner.eatValue(swapped)).toHaveText('1 por.');

    const entries = await listMealPlanWeek(page, isoWeekStartString(todayLocalString()));
    const entry = entries.find(item => item.id === original.id);
    expect(entry?.cookPortions).toBe(3);
    expect(entry?.eatPortions).toBe(1);
    expect(entry?.eatUnit).toBe('portion');

    await page.reload();
    await expect(planner.cookValue(planner.mealCardByTitle('Swap Replacement'))).toHaveText('3 portions');
    await expect(planner.eatValue(planner.mealCardByTitle('Swap Replacement'))).toHaveText('1 por.');
  });

  test('should clear the Eating Out flag and restore portions when swapping an Eating Out entry', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const pizza = await createPlannerRecipe(page, plannerRecipePayload('Out Pizza', { defaultSlots: ['supper'] }));
    await createPlannerRecipe(page, plannerRecipePayload('Out Salad', { defaultSlots: ['supper'] }));

    const planner = new MealPlanPage(page);
    const suggestions = new MealPlanSuggestionsPage(page);
    await planner.goto();

    const eatingOut = await createMealPlanEntry(page, {
      planDate: todayLocalString(),
      slot: 'supper',
      recipeId: pizza.id,
      cookPortions: 2,
      eatPortions: 3,
      eatUnit: 'portion',
      eatingOut: true,
      saveQuickAsProduct: false,
    });

    // The Eat Portions row is a Macro Mode surface, so the swap proof runs there.
    await startInMacroMode(page);
    const card = planner.mealCardByTitle('Out Pizza');
    await expect(card.getByTestId('meal-card-eating-out-note')).toBeVisible();
    await expect(card.getByTestId('meal-eat-row')).toHaveCount(0);

    await suggestions.openSwapFromCard(card, 'meal-card-swap');
    await suggestions.suggestionRow('Out Salad').click();

    await expect(planner.toastWith('Swapped to')).toBeVisible();
    await expect(planner.dialog).toHaveCount(0);

    const swapped = planner.mealCardByTitle('Out Salad');
    await expect(swapped.getByTestId('meal-card-eating-out-note')).toHaveCount(0);
    await expect(planner.cookValue(swapped)).toHaveText('2 portions');
    await expect(planner.eatValue(swapped)).toHaveText('1 por.');

    const entries = await listMealPlanWeek(page, isoWeekStartString(todayLocalString()));
    const entry = entries.find(item => item.id === eatingOut.id);
    expect(entry?.eatingOut).toBe(false);
    expect(entry?.eatPortions).toBe(1);
    expect(entry?.cookPortions).toBe(2);
  });
});
