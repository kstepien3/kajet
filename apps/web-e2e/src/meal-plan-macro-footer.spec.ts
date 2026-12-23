import { expect, test } from './helpers/e2e-fixtures';
import { createPlannerRecipe, plannerRecipePayload, startInMacroMode } from './helpers/meal-plan.api';
import { MealPlanPage } from './helpers/meal-plan.page';
import { addDaysString, formatFullDayHeading, todayLocalString } from './helpers/meal-plan-dates';

test.describe('Kajet Slice 4C - Docked MacroFooter & Cooking Mode round trip', () => {
  test('should hide the missing-macros row when every meal has macros', async ({ page, signedInMember }) => {
    void signedInMember;
    // Seed before the planner loads so the day view's recipe map already knows the recipe.
    await createPlannerRecipe(page, plannerRecipePayload('Footer Oats'));
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page, null);

    await planner.openSlotDialog('breakfast');
    await planner.recipeRow('Footer Oats').click();
    await expect(planner.toastWith('to your plan')).toBeVisible();

    await expect(planner.macroFooter).toBeVisible();
    await expect(planner.dockSlot.getByTestId('macro-footer')).toHaveCount(1);
    await expect(planner.macroFooterBars).toHaveCount(4);
    // Goals unset: consumed totals only, no `/goal` part.
    await expect(planner.macroBarValue('kcal')).toHaveText('300');
    await expect(planner.macroBarValue('protein')).toHaveText('20g');

    // No meal lacks macros, so the note row and its check link stay hidden.
    await expect(planner.macrosNote).toBeHidden();
    await expect(planner.checkLink).toBeHidden();
  });

  test('should live-update val/goal bars as Quick Kcal entries change and clear on Remove', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page, { kcal: 2000, proteinG: 120, carbsG: 250, fatG: 70 });

    await planner.quickKcalShortcut.click();
    await planner.fillQuickKcalForm(
      { name: 'Balance shake', kcal: '500', proteinG: '40', carbsG: '60', fatG: '10' },
      false
    );
    await planner.submitQuickKcalForm();
    await expect(planner.quickCardByTitle('Balance shake')).toBeVisible();

    await expect(planner.macroBarValue('kcal')).toHaveText('500/2,000');
    await expect(planner.macroBarValue('protein')).toHaveText('40/120g');
    await expect(planner.macroBarValue('carbs')).toHaveText('60/250g');
    await expect(planner.macroBarValue('fat')).toHaveText('10/70g');

    // A second quick entry stacks into the totals.
    await planner.quickKcalShortcut.click();
    await planner.fillQuickKcalForm(
      { name: 'Evening snack', kcal: '250', proteinG: '5', carbsG: '30', fatG: '8' },
      false
    );
    await planner.submitQuickKcalForm();
    await expect(planner.macroBarValue('kcal')).toHaveText('750/2,000');

    // Remove clears the day back to zero.
    await planner.quickCardByTitle('Balance shake').getByTestId('quick-kcal-remove').click();
    await expect(planner.quickCardByTitle('Balance shake')).toHaveCount(0);
    await expect(planner.macroBarValue('kcal')).toHaveText('250/2,000');

    await page.reload();
    await expect(planner.macroBarValue('kcal')).toHaveText('250/2,000');
  });

  test('should surface a macros-missing note for recipes without macros', async ({ page, signedInMember }) => {
    void signedInMember;
    await createPlannerRecipe(page, plannerRecipePayload('Macro-less Stew', { withMacros: false }));
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page);

    await planner.openSlotDialog('supper');
    await planner.recipeRow('Macro-less Stew').click();

    const card = planner.mealCardByTitle('Macro-less Stew');
    await expect(card.getByTestId('meal-card-macros-unavailable')).toBeVisible();
    await expect(planner.macrosNote).toBeVisible();
    await expect(planner.macrosNote).toContainText('Some meals have no macros yet');
    await expect(planner.checkLink).toBeVisible();
    await expect(planner.checkLink).toContainText('Check');

    // The check link scrolls to the first macro-less card instead of navigating.
    const urlBefore = page.url();
    await planner.checkLink.click();
    await expect(page).toHaveURL(urlBefore);
  });

  test('should dock the MacroFooter below the Active Cooking Banner and above the mobile bottom nav', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    await page.setViewportSize({ width: 390, height: 844 });
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page);

    const recipe = await createPlannerRecipe(page, plannerRecipePayload('Dock Tray'));
    const targetDate = addDaysString(todayLocalString(), 1);
    await planner.goto(targetDate);
    await planner.openSlotDialog('breakfast');
    await planner.recipeRow('Dock Tray').click();
    await expect(planner.mealCardByTitle('Dock Tray')).toBeVisible();

    // Launch Cooking Mode from the planned meal, then minimize: the session stays alive.
    await planner.launchCooking(planner.mealCardByTitle('Dock Tray'));
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));

    await page.getByTestId('cooking-minimize-button').click();
    await expect(page).toHaveURL(new RegExp(`date=${targetDate}$`));
    await expect(planner.dayHeading).toHaveText(formatFullDayHeading(targetDate));

    const banner = planner.dockSlot.getByTestId('cooking-banner');
    const footer = planner.dockSlot.getByTestId('macro-footer');
    const bottomNav = page.getByTestId('app-shell-mobile-bottom-nav');
    await expect(banner).toBeVisible();
    await expect(footer).toBeVisible();
    await expect(bottomNav).toBeVisible();

    const bannerBox = await banner.boundingBox();
    const footerBox = await footer.boundingBox();
    const navBox = await bottomNav.boundingBox();
    expect(bannerBox?.y ?? Number.NaN).toBeLessThan(footerBox?.y ?? Number.POSITIVE_INFINITY);
    expect(footerBox?.y ?? Number.NaN).toBeLessThan(navBox?.y ?? Number.POSITIVE_INFINITY);
  });

  test('should return from Cooking Mode to the exact planned date via Close', async ({ page, signedInMember }) => {
    void signedInMember;
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page);

    const recipe = await createPlannerRecipe(page, plannerRecipePayload('Return Trip Risotto'));
    const targetDate = addDaysString(todayLocalString(), 2);
    await planner.goto(targetDate);
    await planner.openSlotDialog('breakfast');
    await planner.recipeRow('Return Trip Risotto').click();

    await planner.launchCooking(planner.mealCardByTitle('Return Trip Risotto'));
    await expect(page).toHaveURL(new RegExp(`/cook/${recipe.id}$`));
    await expect(page.getByTestId('cooking-header')).toBeVisible();

    await page.getByTestId('cooking-close-button').click();
    await expect(page).toHaveURL(new RegExp(`^.*\\/meal-plan\\?date=${targetDate}$`));
    await expect(planner.dayHeading).toHaveText(formatFullDayHeading(targetDate));
    await expect(planner.mealCardByTitle('Return Trip Risotto')).toBeVisible();
  });
});
