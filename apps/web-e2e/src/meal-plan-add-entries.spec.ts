import type { Page } from '@playwright/test';

import { expect, test } from './helpers/e2e-fixtures';
import {
  createPersonalProduct,
  createPlannerRecipe,
  listMealPlanWeek,
  listPersonalProducts,
  personalProductPayload,
  plannerRecipePayload,
  startInMacroMode,
} from './helpers/meal-plan.api';
import { MealPlanPage } from './helpers/meal-plan.page';
import { isoWeekStartString, todayLocalString } from './helpers/meal-plan-dates';

/** Signs the fresh member in, flips them to Macro Mode, and lands on the planner for today. */
async function gotoPlannerInMacroMode(page: Page): Promise<MealPlanPage> {
  const planner = new MealPlanPage(page);
  await planner.goto();
  await startInMacroMode(page);
  await expect(planner.dayHeading).toBeVisible();
  return planner;
}

test.describe('Kajet Slice 4C - Adding Recipe, Compound Meal & Quick Kcal entries', () => {
  test('should add a Recipe from a slot dialog with default portions and a success toast', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    // Seed before the planner loads so the day view's recipe map already knows the recipe.
    await createPlannerRecipe(page, plannerRecipePayload('Oatmeal Bowl'));
    const planner = await gotoPlannerInMacroMode(page);

    await planner.openSlotDialog('breakfast');
    await expect(planner.tabRecipes).toHaveAttribute('aria-selected', 'true');
    await planner.recipeRow('Oatmeal Bowl').click();

    await expect(planner.toastWith('to your plan')).toBeVisible();
    await expect(planner.dialog).toHaveCount(0);

    const card = planner.mealCardByTitle('Oatmeal Bowl');
    await expect(card).toBeVisible();
    await expect(planner.cookValue(card)).toHaveText('2 portions');
    await expect(planner.eatValue(card)).toHaveText('1 por.');
    await expect(planner.slotEmpty('breakfast')).toHaveCount(0);
    await expect(planner.slotAddMealButton('breakfast')).toContainText('Add another');

    await page.reload();
    await expect(planner.mealCardByTitle('Oatmeal Bowl')).toBeVisible();
  });

  test('should build a Compound Meal with 25 g component steppers and shared Cook Portions', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const planner = await gotoPlannerInMacroMode(page);

    await planner.buildCompoundMeal('supper', [
      { label: 'Greek yogurt', kcal: '60', proteinG: '10', carbsG: '4', fatG: '0' },
    ]);

    await expect(planner.toastWith('to your plan')).toBeVisible();
    const card = planner.compoundCards.filter({ hasText: 'Greek yogurt' });
    await expect(card).toBeVisible();
    await expect(card.getByTestId('compound-badge')).toContainText('Compound meal (1)');
    await expect(card.getByTestId('compound-title')).toHaveText('Greek yogurt');

    // Component gram stepper: 100 g default, 25 g steps, positive floor.
    const grams = planner.componentGramValue(card, 0);
    await expect(grams).toHaveText('100 g');
    await planner.stepComponentGrams(card, 'Greek yogurt', 'increase');
    await expect(grams).toHaveText('125 g');
    await planner.stepComponentGrams(card, 'Greek yogurt', 'decrease');
    await planner.stepComponentGrams(card, 'Greek yogurt', 'decrease');
    await expect(grams).toHaveText('75 g');

    // Shared Cook Portions stepper steps in 0.5 increments.
    const cookValue = card.getByTestId('compound-cook-value');
    await expect(cookValue).toHaveText('1');
    await planner.stepCookCompound(card, 'increase');
    await expect(cookValue).toHaveText('1.5');

    // The coalesced stepper PATCHes must land before the reload proves persistence.
    const today = todayLocalString();
    await expect
      .poll(async () => {
        const entries = await listMealPlanWeek(page, isoWeekStartString(today));
        const compound = entries.find(entry => entry.entryKind === 'compound');
        return compound ? `${compound.components?.[0]?.eatGrams}/${compound.cookPortions}` : null;
      })
      .toBe('75/1.5');

    await page.reload();
    await expect(planner.componentGramValue(card, 0)).toHaveText('75 g');
    await expect(card.getByTestId('compound-cook-value')).toHaveText('1.5');
  });

  test('should log Quick Kcal manually with save-for-future, then 1-tap it from saved products and the day-header shortcut', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const planner = await gotoPlannerInMacroMode(page);

    await planner.quickKcalShortcut.click();
    await expect(planner.tabQuick).toHaveAttribute('aria-selected', 'true');
    await expect(planner.quickKcalForm).toBeVisible();
    await expect(planner.quickSaveSwitch).toHaveAttribute('aria-checked', 'true');

    await planner.fillQuickKcalForm(
      { name: 'Protein shake', kcal: '250', proteinG: '30', carbsG: '10', fatG: '5' },
      true
    );
    await planner.submitQuickKcalForm();

    await expect(planner.toastWith('Protein shake')).toBeVisible();
    await expect(planner.dialog).toHaveCount(0);
    await expect(planner.quickCardByTitle('Protein shake')).toBeVisible();
    await expect(planner.slotSection('snack_other').getByTestId('quick-kcal-card')).toHaveCount(1);

    // The saved product is a personal Product with per100 === perServing (gramsPerPiece 100).
    const products = await listPersonalProducts(page);
    expect(products).toHaveLength(1);
    expect(products[0].name).toBe('Protein shake');
    expect(products[0].source).toBe('personal');
    expect(products[0].defaultUnit).toBe('pcs');
    expect(products[0].gramsPerPiece).toBe(100);
    expect(products[0].macrosPer100g).toEqual({ kcal: 250, proteinG: 30, carbsG: 10, fatG: 5 });

    // 1-tap logging from the Quick Kcal tab renders as `X kcal / serving · 1 pcs`.
    await planner.openSlotDialog('snack_other');
    await planner.switchToAddMealTab('quick');
    const savedRow = planner.quickProductRow('Protein shake');
    await expect(savedRow).toBeVisible();
    await expect(savedRow).toContainText('250 kcal / serving · 1 pcs');
    await savedRow.click();

    await expect(planner.dialog).toHaveCount(0);
    await expect(planner.quickCardByTitle('Protein shake')).toHaveCount(2);
  });

  test("should 1-tap a saved product from Profile into today's Snack slot", async ({ page, signedInMember }) => {
    void signedInMember;
    const planner = await gotoPlannerInMacroMode(page);
    await createPersonalProduct(
      page,
      personalProductPayload('Overnight oats', { kcal: 350, proteinG: 12, carbsG: 45, fatG: 9 })
    );

    await page.goto('/profile');
    await expect(planner.savedProductsSection).toBeVisible();
    const row = planner.savedProductRow('Overnight oats');
    await expect(row).toBeVisible();
    await expect(row).toContainText('350 kcal / serving · 1 pcs');

    await planner.addSavedProductToday('Overnight oats');
    await expect(planner.toastWith('Overnight oats')).toBeVisible();

    await planner.goto(todayLocalString());
    const snackCard = planner.quickCardByTitle('Overnight oats');
    await expect(snackCard).toBeVisible();
    await expect(planner.slotSection('snack_other').getByTestId('quick-kcal-card')).toHaveCount(1);
  });

  test('should hide the Quick Kcal tab and entries entirely in Simple Mode', async ({ page, signedInMember }) => {
    void signedInMember;
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page);

    await planner.quickKcalShortcut.click();
    await expect(planner.quickKcalForm).toBeVisible();
    await planner.fillQuickKcalForm(
      { name: 'Hidden shake', kcal: '120', proteinG: '10', carbsG: '8', fatG: '2' },
      false
    );
    await planner.submitQuickKcalForm();
    await expect(planner.quickCardByTitle('Hidden shake')).toBeVisible();

    // Flip to Simple Mode through the shell switch (the Parents Test surface).
    const shellSwitch = page.getByTestId('desktop-macro-mode-toggle').getByRole('switch');
    await shellSwitch.click();
    await expect(shellSwitch).toHaveAttribute('aria-checked', 'false');

    await expect(planner.quickKcalShortcut).toBeHidden();
    await expect(planner.quickCards).toHaveCount(0);

    await planner.openSlotDialog('breakfast');
    await expect(planner.tabQuick).toHaveCount(0);
    await expect(planner.addMealTabs.getByRole('tab')).toHaveCount(2);

    await page.reload();
    await expect(planner.quickCards).toHaveCount(0);
  });
});
