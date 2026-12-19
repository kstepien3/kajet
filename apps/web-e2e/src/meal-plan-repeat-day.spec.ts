import { expect, test } from './helpers/e2e-fixtures';
import {
  createMealPlanEntry,
  createPlannerRecipe,
  plannerRecipePayload,
  startInMacroMode,
} from './helpers/meal-plan.api';
import { MealPlanPage } from './helpers/meal-plan.page';
import { isoWeekStartString, shiftWeekString, todayLocalString } from './helpers/meal-plan-dates';

const QUICK_MACROS = { kcal: 180, proteinG: 12, carbsG: 22, fatG: 4 };

test.describe('Kajet Slice 4C - "Repeat this day today" replace vs append', () => {
  test('should copy a past day into an empty today immediately, without asking', async ({ page, signedInMember }) => {
    void signedInMember;
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page);

    const today = todayLocalString();
    const lastWeekMonday = shiftWeekString(isoWeekStartString(today), -1);
    const recipe = await createPlannerRecipe(page, plannerRecipePayload('Repeat Risotto'));

    await createMealPlanEntry(page, {
      planDate: lastWeekMonday,
      slot: 'breakfast',
      recipeId: recipe.id,
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });
    await createMealPlanEntry(page, {
      planDate: lastWeekMonday,
      slot: 'snack_other',
      quickMacros: QUICK_MACROS,
      customLabel: 'Repeat shake',
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    await planner.goto(lastWeekMonday);
    await expect(planner.historyBadge).toBeVisible();
    await expect(planner.repeatDayButton).toBeVisible();

    await planner.repeatDayButton.click();
    await expect(planner.repeatDayDialogBody).toHaveCount(0);
    await expect(planner.toastWith('Meals copied to today')).toBeVisible();

    await planner.goto(today);
    await expect(planner.mealCardByTitle('Repeat Risotto')).toBeVisible();
    await expect(planner.quickCardByTitle('Repeat shake')).toBeVisible();
    await expect(planner.mealDots).toHaveCount(1);
  });

  test('should ask Replace vs Add when today already has meals and honor both modes', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page);

    const today = todayLocalString();
    const lastWeekMonday = shiftWeekString(isoWeekStartString(today), -1);
    const repeatRecipe = await createPlannerRecipe(page, plannerRecipePayload('Copied Goulash'));
    const existingRecipe = await createPlannerRecipe(page, plannerRecipePayload('Existing Lunch'));

    await createMealPlanEntry(page, {
      planDate: lastWeekMonday,
      slot: 'lunch_dinner',
      recipeId: repeatRecipe.id,
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    await planner.goto(lastWeekMonday);
    await expect(planner.repeatDayButton).toBeVisible();
    await planner.repeatDayButton.click();
    await expect(planner.toastWith('Meals copied to today')).toBeVisible();

    // Today already holds a meal: the next repeat must ask first.
    await createMealPlanEntry(page, {
      planDate: today,
      slot: 'lunch_dinner',
      recipeId: existingRecipe.id,
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    await planner.goto(lastWeekMonday);
    await planner.repeatDayButton.click();
    await expect(planner.repeatDayDialogBody).toBeVisible();
    await planner.repeatAppendButton.click();
    await expect(planner.toastWith('Meals copied to today')).toBeVisible();

    await planner.goto(today);
    await expect(planner.mealCardByTitle('Existing Lunch')).toBeVisible();
    // The first (empty-today) repeat already copied the day, so append stacks a second copy.
    await expect(planner.mealCardByTitle('Copied Goulash')).toHaveCount(2);
    await expect(planner.mealCards).toHaveCount(3);

    // Append again, then choose Replace: today ends up holding only the copied day.
    await planner.goto(lastWeekMonday);
    await planner.repeatDayButton.click();
    await expect(planner.repeatDayDialogBody).toBeVisible();
    await planner.repeatReplaceButton.click();
    await expect(planner.toastWith('Meals copied to today')).toBeVisible();

    await planner.goto(today);
    await expect(planner.mealCardByTitle('Copied Goulash')).toHaveCount(1);
    await expect(planner.mealCardByTitle('Existing Lunch')).toHaveCount(0);
    await expect(planner.mealCards).toHaveCount(1);
  });
});
