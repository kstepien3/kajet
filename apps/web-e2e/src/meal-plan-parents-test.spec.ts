import type { Locator } from '@playwright/test';

import { expect, test } from './helpers/e2e-fixtures';
import {
  createMealPlanEntry,
  createPlannerRecipe,
  plannerRecipePayload,
  startInMacroMode,
} from './helpers/meal-plan.api';
import { MealPlanPage } from './helpers/meal-plan.page';
import { isoWeekStartString, shiftWeekString, todayLocalString } from './helpers/meal-plan-dates';

test.describe('Kajet Slice 4C - Parents Test: touch targets & zero Slice 5 controls', () => {
  test('should keep the key planner controls at least 40px tall', async ({ page, signedInMember }) => {
    void signedInMember;
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page);

    const today = todayLocalString();
    const recipe = await createPlannerRecipe(page, plannerRecipePayload('Parents Test Porridge'));
    await createMealPlanEntry(page, {
      planDate: today,
      slot: 'breakfast',
      recipeId: recipe.id,
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    await planner.goto(today);
    await expect(planner.mealCardByTitle('Parents Test Porridge')).toBeVisible();

    const controls: readonly { name: string; locator: Locator }[] = [
      { name: 'week previous', locator: planner.weekPreviousButton },
      { name: 'week next', locator: planner.weekNextButton },
      { name: 'day strip cell', locator: planner.dayCellAt(0) },
      { name: 'slot add meal', locator: planner.slotAddMealButton('snack_other') },
      { name: 'quick kcal shortcut', locator: planner.quickKcalShortcut },
      { name: 'cook portions decrease', locator: planner.mealCards.getByTestId('meal-cook-decrease') },
      { name: 'cook portions increase', locator: planner.mealCards.getByTestId('meal-cook-increase') },
      { name: 'eat portions increase', locator: planner.mealCards.getByTestId('meal-eat-increase') },
    ];

    for (const { name, locator } of controls) {
      await expect(locator, `${name} visible`).toBeVisible();
      const box = await locator.boundingBox();
      expect(box?.height ?? 0, `${name} touch target height`).toBeGreaterThanOrEqual(40);
    }
  });

  test('should ship zero Slice 5 suggestion controls on the planner, even over the macro goal', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page, { kcal: 2000, proteinG: 120, carbsG: 250, fatG: 70 });

    const today = todayLocalString();
    await createMealPlanEntry(page, {
      planDate: today,
      slot: 'snack_other',
      quickMacros: { kcal: 2500, proteinG: 10, carbsG: 300, fatG: 90 },
      customLabel: 'Over-limit shake',
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    await planner.goto(today);
    await expect(planner.quickCardByTitle('Over-limit shake')).toBeVisible();
    // The over-limit state must not resurrect the Slice 5 "+X kcal · Lighter" trigger.
    await expect(planner.macroBarValue('kcal')).toHaveText('2,500/2,000');

    await expect(page.getByRole('button', { name: /^(Suggest|Suggest Day|Swap)$/i })).toHaveCount(0);
    await expect(page.getByText(/Lighter/i)).toHaveCount(0);
    await expect(page.getByText(/\+\s*\d+\s*kcal/i)).toHaveCount(0);

    // The same holds on a past week day view (History badge surface).
    await planner.goto(shiftWeekString(isoWeekStartString(today), -1));
    await expect(page.getByRole('button', { name: /^(Suggest|Suggest Day|Swap)$/i })).toHaveCount(0);
    await expect(page.getByText(/Lighter/i)).toHaveCount(0);
  });
});
