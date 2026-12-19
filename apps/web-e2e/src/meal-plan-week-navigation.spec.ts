import { expect, test } from './helpers/e2e-fixtures';
import { createMealPlanEntry, createPlannerRecipe, plannerRecipePayload } from './helpers/meal-plan.api';
import { MealPlanPage } from './helpers/meal-plan.page';
import {
  addDaysString,
  formatFullDayHeading,
  formatWeekRangeLabel,
  isoWeekStartString,
  shiftWeekString,
  todayLocalString,
  weekDateStrings,
} from './helpers/meal-plan-dates';

test.describe('Kajet Slice 4C - Planner ISO week navigation & ?date= URL sync', () => {
  test('should default to local today, fall back on a missing or invalid ?date=, and render four empty slots', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const planner = new MealPlanPage(page);
    const today = todayLocalString();

    await planner.goto();

    await expect(planner.dayHeading).toHaveText(formatFullDayHeading(today));
    await expect(planner.weekRangeLabel).toHaveText(formatWeekRangeLabel(isoWeekStartString(today)));
    await expect(planner.dayStripDays).toHaveCount(7);
    await expect(planner.slotEmpty('breakfast')).toBeVisible();
    await expect(planner.slotEmpty('lunch_dinner')).toBeVisible();
    await expect(planner.slotEmpty('supper')).toBeVisible();
    await expect(planner.slotEmpty('snack_other')).toBeVisible();
    await expect(planner.historyBadge).toBeHidden();

    await planner.goto('not-a-date');
    await expect(planner.dayHeading).toHaveText(formatFullDayHeading(today));

    await planner.goto('2026-13-45');
    await expect(planner.dayHeading).toHaveText(formatFullDayHeading(today));
  });

  test('should step past, current, and future ISO weeks with the arrows and jump back with Today', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const planner = new MealPlanPage(page);
    const today = todayLocalString();
    const thisMonday = isoWeekStartString(today);
    const lastMonday = shiftWeekString(thisMonday, -1);
    const nextMonday = shiftWeekString(thisMonday, 1);

    await planner.goto();
    await expect(planner.weekTodayButton).toBeHidden();

    await planner.weekPreviousButton.click();
    await expect(page).toHaveURL(new RegExp(`date=${lastMonday}$`));
    await expect(planner.dayHeading).toHaveText(formatFullDayHeading(lastMonday));
    await expect(planner.historyBadge).toBeVisible();
    await expect(planner.weekTodayButton).toBeVisible();

    await planner.weekNextButton.click();
    await expect(page).toHaveURL(new RegExp(`date=${thisMonday}$`));
    await expect(planner.historyBadge).toBeHidden();

    await planner.weekNextButton.click();
    await expect(page).toHaveURL(new RegExp(`date=${nextMonday}$`));
    await expect(planner.historyBadge).toBeHidden();
    await expect(planner.weekTodayButton).toBeVisible();

    await planner.weekTodayButton.click();
    await expect(page).toHaveURL(new RegExp(`date=${today}$`));
    await expect(planner.dayHeading).toHaveText(formatFullDayHeading(today));
    await expect(planner.weekTodayButton).toBeHidden();
  });

  test('should sync ?date= from the 7-day strip, mark planned days with dots, and persist across reload', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const planner = new MealPlanPage(page);
    const today = todayLocalString();
    const thisMonday = isoWeekStartString(today);
    const week = weekDateStrings(thisMonday);
    // Pick a day of the current week that is not today, so the strip and store agree on one week.
    const todayIndex = (new Date().getDay() + 6) % 7;
    const targetIndex = (todayIndex + 2) % 7;
    const targetDate = week[targetIndex];

    const recipe = await createPlannerRecipe(page, plannerRecipePayload('Strip Dot Oats'));
    await createMealPlanEntry(page, {
      planDate: targetDate,
      slot: 'lunch_dinner',
      recipeId: recipe.id,
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    await planner.goto();
    await expect(planner.dayStripDays).toHaveCount(7);
    await expect(planner.mealDots).toHaveCount(1);

    await planner.dayCellAt(targetIndex).click();
    await expect(page).toHaveURL(new RegExp(`date=${targetDate}$`));
    await expect(planner.dayHeading).toHaveText(formatFullDayHeading(targetDate));
    await expect(planner.dayCellAt(targetIndex)).toHaveAttribute('aria-pressed', 'true');
    await expect(planner.dayCellAt(targetIndex).getByTestId('day-meal-dot')).toBeVisible();

    await page.reload();
    await expect(page).toHaveURL(new RegExp(`date=${targetDate}$`));
    await expect(planner.dayHeading).toHaveText(formatFullDayHeading(targetDate));
    await expect(planner.dayCellAt(targetIndex)).toHaveAttribute('aria-pressed', 'true');
  });

  test('should keep a past week editable with the History badge and a future week clean', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const planner = new MealPlanPage(page);
    const today = todayLocalString();
    const lastFriday = addDaysString(shiftWeekString(isoWeekStartString(today), -1), 4);

    const recipe = await createPlannerRecipe(page, plannerRecipePayload('Retro Logging Stew'));
    await createMealPlanEntry(page, {
      planDate: lastFriday,
      slot: 'supper',
      recipeId: recipe.id,
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    await planner.goto(lastFriday);
    await expect(planner.historyBadge).toBeVisible();
    await expect(planner.mealCardByTitle('Retro Logging Stew')).toBeVisible();
    await expect(planner.mealCards.getByTestId('meal-cook-value')).toBeVisible();

    await planner.goto(shiftWeekString(isoWeekStartString(today), 1));
    await expect(planner.historyBadge).toBeHidden();
    await expect(planner.slotEmpty('breakfast')).toBeVisible();
  });
});
