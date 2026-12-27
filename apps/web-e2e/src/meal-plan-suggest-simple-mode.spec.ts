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

async function expectTouchTargetAtLeast(locator: Locator, name: string): Promise<void> {
  await expect(locator, `${name} visible`).toBeVisible();
  const box = await locator.boundingBox();
  expect(box?.height ?? 0, `${name} touch target height`).toBeGreaterThanOrEqual(40);
}

test.describe('Kajet Slice 5C - Simple Mode Parents Test for Suggest, Swap and Suggest Day', () => {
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

    await planner.goto(today);
    // Macro Mode baseline: the over-limit day exposes the Lighter trigger.
    await expect(planner.macroFooterLighterStrip).toBeVisible();

    const shellSwitch = page.getByTestId('desktop-macro-mode-toggle').getByRole('switch');
    await shellSwitch.click();
    await expect(shellSwitch).toHaveAttribute('aria-checked', 'false');

    // Zero macro surfaces: no MacroFooter, no Lighter trigger, no kcal text anywhere.
    await expect(planner.macroFooter).toHaveCount(0);
    await expect(planner.macroFooterLighterStrip).toHaveCount(0);
    await expect(page.getByText(/Lighter/i)).toHaveCount(0);
    await expect(page.getByText(/kcal/i)).toHaveCount(0);

    // The Suggest Day entry point survives and opens a macro-free dialog.
    await expectTouchTargetAtLeast(suggestions.suggestDayButton, 'suggest day button');
    const dayPreview = suggestions.waitForSuggestedDayResponse();
    await suggestions.openSuggestDayDialog();
    await dayPreview;
    await expect(suggestions.suggestDayDialog).toBeVisible();
    await expect(suggestions.suggestDayRows).toHaveCount(4);
    // The occupied lunch slot reveals the Replace/Fill toggle, so it joins the touch-target audit.
    await expectTouchTargetAtLeast(suggestions.suggestDayModeReplace, 'suggest day mode replace');
    await expectTouchTargetAtLeast(suggestions.suggestDayModeFill, 'suggest day mode fill');
    await expect(page.getByText(/Matched to your goal/)).toHaveCount(0);
    await expect(page.getByText('Suggested day total')).toHaveCount(0);
    await expect(suggestions.suggestDayDialog.getByTestId('suggest-day-row-macros')).toHaveCount(0);
    await expectTouchTargetAtLeast(suggestions.suggestDayShuffle, 'suggest day shuffle');
    await expectTouchTargetAtLeast(suggestions.suggestDayApply, 'suggest day apply');
    await suggestions.closeDialog();
    await expect(planner.dialog).toHaveCount(0);
    await expect(page.getByText(/kcal/i)).toHaveCount(0);

    // The card Swap dialog stays macro-free with a >=40px trigger and rows.
    const card = planner.mealCardByTitle('Feast Platter');
    await expectTouchTargetAtLeast(card.getByTestId('meal-card-swap'), 'meal card swap');
    await suggestions.openSwapFromCard(card, 'meal-card-swap');
    await expect(suggestions.swapSuggestDialog).toBeVisible();
    await expect(suggestions.swapSuggestCalloutKcal).toHaveCount(0);
    await expect(suggestions.swapSuggestRows.first()).toBeVisible();
    await expect(suggestions.swapSuggestRows.first().getByTestId('swap-suggest-savings')).toHaveCount(0);
    await expect(page.getByText(/Currently:/)).toHaveCount(0);
    await expect(page.getByText(/kcal/i)).toHaveCount(0);
    await suggestions.closeDialog();
    await expect(planner.dialog).toHaveCount(0);

    // The empty-slot Suggest dialog stays macro-free with a >=40px trigger.
    await expectTouchTargetAtLeast(suggestions.slotSuggestButton('breakfast'), 'slot suggest');
    const slotSeed = suggestions.waitForSlotSuggestionSeed();
    await suggestions.openSlotSuggestions('breakfast');
    await slotSeed;
    await expect(suggestions.swapSuggestRows.first()).toBeVisible();
    await expect(page.getByText(/kcal/i)).toHaveCount(0);
    await suggestions.closeDialog();
    await expect(planner.dialog).toHaveCount(0);
  });
});
