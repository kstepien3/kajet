import { expect, test } from './helpers/e2e-fixtures';
import {
  createMealPlanEntry,
  createPlannerRecipe,
  plannerRecipePayload,
  startInMacroMode,
} from './helpers/meal-plan.api';
import { MealPlanPage } from './helpers/meal-plan.page';
import { todayLocalString } from './helpers/meal-plan-dates';

test.describe('Kajet Slice 4C - Simple Mode (Parents Test) hides all macro surfaces', () => {
  test('should hide MacroFooter, Eat Portions and Quick Kcal while keeping Cook Portions and gram amounts', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page);

    const today = todayLocalString();
    const recipe = await createPlannerRecipe(page, plannerRecipePayload('Family Pancakes'));
    await createMealPlanEntry(page, {
      planDate: today,
      slot: 'breakfast',
      recipeId: recipe.id,
      cookPortions: 2,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });
    await createMealPlanEntry(page, {
      planDate: today,
      slot: 'supper',
      components: [
        {
          id: 'comp-1',
          label: 'Lentil mix',
          eatGrams: 100,
          stepGrams: 25,
          macrosPer100g: { kcal: 120, proteinG: 8, carbsG: 15, fatG: 2 },
        },
      ],
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });
    await createMealPlanEntry(page, {
      planDate: today,
      slot: 'snack_other',
      quickMacros: { kcal: 150, proteinG: 10, carbsG: 20, fatG: 3 },
      customLabel: 'Secret shake',
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    await planner.goto(today);

    // Macro Mode baseline: every macro surface is present.
    await expect(planner.macroFooter).toBeVisible();
    await expect(planner.mealCards.getByTestId('meal-eat-row')).toHaveCount(1);
    await expect(planner.quickCards).toHaveCount(1);
    await expect(planner.compoundCards.getByTestId('compound-gram-value')).toHaveCount(1);

    // Flip to Simple Mode through the shell switch.
    const shellSwitch = page.getByTestId('desktop-macro-mode-toggle').getByRole('switch');
    await shellSwitch.click();
    await expect(shellSwitch).toHaveAttribute('aria-checked', 'false');

    await expect(planner.macroFooter).toHaveCount(0);
    await expect(planner.mealCards.getByTestId('meal-eat-row')).toHaveCount(0);
    await expect(planner.quickCards).toHaveCount(0);

    // Cook Portions and compound gram amounts survive for parents and family cooks.
    await expect(planner.cookValue(planner.mealCardByTitle('Family Pancakes'))).toHaveText('2 portions');
    await expect(planner.compoundCards.getByTestId('compound-gram-value')).toHaveCount(1);
    await expect(planner.compoundCards.getByTestId('compound-cook-value')).toBeVisible();

    // The Add-meal dialog drops the Quick Kcal tab entirely.
    await planner.openSlotDialog('snack_other');
    await expect(planner.tabQuick).toHaveCount(0);
    await expect(planner.addMealTabs.getByRole('tab')).toHaveCount(2);
  });

  test('should never dock the MacroFooter outside the Meal Plan route', async ({ page, signedInMember }) => {
    void signedInMember;
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page);

    await expect(planner.macroFooter).toBeVisible();

    await page.goto('/recipes');
    await expect(planner.macroFooter).toHaveCount(0);

    await page.goto('/profile');
    await expect(planner.macroFooter).toHaveCount(0);
  });
});
