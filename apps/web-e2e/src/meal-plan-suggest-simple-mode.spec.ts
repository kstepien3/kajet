import type { Locator } from '@playwright/test';

import { expect, test } from './helpers/e2e-fixtures';
import {
  createMealPlanEntry,
  createPlannerRecipe,
  DEFAULT_GOALS,
  plannerRecipePayload,
  startInMacroMode,
} from './helpers/meal-plan.api';
import { MealPlanPage } from './helpers/meal-plan.page';
import { todayLocalString } from './helpers/meal-plan-dates';
import { MealPlanSuggestionsPage } from './helpers/meal-plan-suggestions.page';
import { ShellPage } from './helpers/shell.page';

async function expectTouchTargetAtLeast(locator: Locator, name: string): Promise<void> {
  await expect(locator, `${name} visible`).toBeVisible();
  const box = await locator.boundingBox();
  expect(box?.height ?? 0, `${name} touch target height`).toBeGreaterThanOrEqual(40);
}

test.describe('Simple Mode Parents Test for Suggest, Swap and Suggest Day', () => {
  test('should keep Suggest, Swap and Suggest Day usable with zero macro surfaces and >=40px targets', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const feast = await createPlannerRecipe(
      page,
      plannerRecipePayload('Feast Platter', {
        macros: { kcal: 1300, proteinG: 60, carbsG: 100, fatG: 70 },
        defaultSlots: ['lunch_dinner'],
      })
    );
    await createPlannerRecipe(
      page,
      plannerRecipePayload('Family Pancakes', {
        macros: { kcal: 350, proteinG: 12, carbsG: 55, fatG: 9 },
        defaultSlots: ['breakfast'],
      })
    );
    await createPlannerRecipe(
      page,
      plannerRecipePayload('Garden Salad', {
        macros: { kcal: 250, proteinG: 8, carbsG: 20, fatG: 12 },
        defaultSlots: ['supper'],
      })
    );
    await createPlannerRecipe(
      page,
      plannerRecipePayload('Berry Snack', {
        macros: { kcal: 150, proteinG: 4, carbsG: 30, fatG: 2 },
        defaultSlots: ['snack_other'],
      })
    );

    const planner = new MealPlanPage(page);
    const suggestions = new MealPlanSuggestionsPage(page);
    const shell = new ShellPage(page);
    await planner.goto();
    await startInMacroMode(page, DEFAULT_GOALS);

    const today = todayLocalString();
    await createMealPlanEntry(page, {
      planDate: today,
      slot: 'lunch_dinner',
      recipeId: feast.id,
      cookPortions: 2,
      eatPortions: 2,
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
          label: 'Leftover Pasta',
          eatGrams: 150,
          stepGrams: 25,
          macrosPer100g: { kcal: 160, proteinG: 5, carbsG: 26, fatG: 3 },
        },
      ],
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    await planner.goto(today);
    await expect(planner.macroFooterLighterStrip).toBeVisible();

    await shell.desktopMacroSwitch.click();
    await expect(shell.desktopMacroSwitch).toHaveAttribute('aria-checked', 'false');

    await expect(planner.macroFooter).toHaveCount(0);
    await expect(planner.macroFooterLighterStrip).toHaveCount(0);
    await expect(page.getByText(/Lighter/i)).toHaveCount(0);
    await expect(page.getByText(/kcal/i)).toHaveCount(0);

    await expectTouchTargetAtLeast(suggestions.suggestDayButton, 'suggest day button');
    const dayPreview = suggestions.waitForSuggestedDayResponse();
    await suggestions.openSuggestDayDialog();
    await dayPreview;
    await expect(suggestions.suggestDayDialog).toBeVisible();
    await expect(suggestions.suggestDayRows).toHaveCount(4);
    await expectTouchTargetAtLeast(suggestions.suggestDayRows.first(), 'suggest day row');
    await expectTouchTargetAtLeast(suggestions.suggestDayModeReplace, 'suggest day mode replace');
    await expectTouchTargetAtLeast(suggestions.suggestDayModeFill, 'suggest day mode fill');
    await expect(suggestions.suggestDayTotals).toHaveCount(0);
    await expect(suggestions.suggestDayTotalsGoal).toHaveCount(0);
    await expect(suggestions.suggestDayRowMacros).toHaveCount(0);
    await expect(suggestions.suggestDayDialog.getByText('Goal', { exact: true })).toHaveCount(0);
    await expectTouchTargetAtLeast(suggestions.suggestDayShuffle, 'suggest day shuffle');
    await expectTouchTargetAtLeast(suggestions.suggestDayApply, 'suggest day apply');
    await suggestions.closeDialog();
    await expect(planner.dialog).toHaveCount(0);
    await expect(page.getByText(/kcal/i)).toHaveCount(0);

    const card = planner.mealCardByTitle('Feast Platter');
    await expectTouchTargetAtLeast(card.getByTestId('meal-card-swap'), 'meal card swap');
    await suggestions.openSwapFromCard(card, 'meal-card-swap');
    await expect(suggestions.swapSuggestDialog).toBeVisible();
    await expect(suggestions.swapSuggestCalloutKcal).toHaveCount(0);
    await expect(suggestions.swapSuggestRows.first()).toBeVisible();
    await expectTouchTargetAtLeast(suggestions.swapSuggestRows.first(), 'swap suggest row');
    await expect(suggestions.swapSuggestRows.first().getByTestId('swap-suggest-savings')).toHaveCount(0);
    await expect(page.getByText(/Currently:/)).toHaveCount(0);
    await expect(page.getByText(/kcal/i)).toHaveCount(0);
    await suggestions.closeDialog();
    await expect(planner.dialog).toHaveCount(0);

    await expectTouchTargetAtLeast(
      planner.compoundCards.first().getByTestId('compound-card-swap'),
      'compound card swap'
    );

    await expectTouchTargetAtLeast(suggestions.slotSuggestButton('breakfast'), 'slot suggest');
    const slotSeed = suggestions.waitForSlotSuggestionSeed();
    await suggestions.openSlotSuggestions('breakfast');
    await slotSeed;
    await expect(suggestions.swapSuggestRows.first()).toBeVisible();
    await expectTouchTargetAtLeast(suggestions.swapSuggestRows.first(), 'slot suggest row');
    await expect(page.getByText(/kcal/i)).toHaveCount(0);
    await suggestions.closeDialog();
    await expect(planner.dialog).toHaveCount(0);
  });
});
