import { expect, test } from './helpers/e2e-fixtures';
import { createPlannerRecipe, listMealPlanWeek, plannerRecipePayload, startInMacroMode } from './helpers/meal-plan.api';
import { MealPlanPage } from './helpers/meal-plan.page';
import { isoWeekStartString, todayLocalString } from './helpers/meal-plan-dates';

test.describe('Kajet Slice 4C - Dual-Portion model: Cook Portions vs Eat Portions & unit switching', () => {
  test('should step Cook Portions in 0.5 increments and convert Eat Portions cleanly across eat units', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    // Seed before the planner loads so the day view's recipe map already knows the recipe.
    await createPlannerRecipe(
      page,
      plannerRecipePayload('Tray Bake', {
        unitConversions: { piecesPerPortion: 4, gramsPerPortion: 250 },
      })
    );
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page);

    await planner.openSlotDialog('lunch_dinner');
    await planner.recipeRow('Tray Bake').click();
    await expect(planner.toastWith('to your plan')).toBeVisible();

    const card = planner.mealCardByTitle('Tray Bake');
    await expect(card).toBeVisible();

    // Cook Portions: independent 0.5 stepper, visible in Macro Mode.
    const cookValue = planner.cookValue(card);
    await expect(cookValue).toHaveText('2 portions (8 pcs)');
    await planner.stepCookPortions(card, 'increase');
    await expect(cookValue).toHaveText('2.5 portions (10 pcs)');
    await planner.stepCookPortions(card, 'decrease');
    await expect(cookValue).toHaveText('2 portions (8 pcs)');

    // Eat Portions: direct stepping in 0.5 portion steps.
    const eatValue = planner.eatValue(card);
    await expect(eatValue).toHaveText('1 por.');
    await planner.stepEatPortions(card, 'increase');
    await expect(eatValue).toHaveText('1.5 por.');

    // The unit select only offers the conversions the recipe defines (no ml here).
    const unitSelect = planner.eatUnitSelect(card);
    await expect(unitSelect.locator('option')).toHaveCount(3);
    await expect(unitSelect.locator('option')).toHaveText(['por.', 'pcs', 'g']);

    // 1.5 portions -> 6 pieces (4 pcs/portion), snapped to whole pieces.
    await planner.setEatUnit(card, 'piece');
    await expect(eatValue).toHaveText('6 pcs');

    // 6 pieces -> 375 g snapped to the closest 50 g step -> 400 g.
    await planner.setEatUnit(card, 'g');
    await expect(eatValue).toHaveText('400 g');

    // 400 g -> 1.6 portions snapped to the closest 0.5 portion step -> 1.5 por.
    await planner.setEatUnit(card, 'portion');
    await expect(eatValue).toHaveText('1.5 por.');

    // Cook Portions never follow the Eat Portions unit or amount.
    await expect(cookValue).toHaveText('2 portions (8 pcs)');

    // The coalesced stepper PATCHes must land before the reload proves persistence.
    await expect
      .poll(async () => {
        const entries = await listMealPlanWeek(page, isoWeekStartString(todayLocalString()));
        const entry = entries.find(item => item.recipeId !== null && item.eatUnit === 'portion');
        return entry ? `${entry.eatPortions}/${entry.cookPortions}` : null;
      })
      .toBe('1.5/2');

    await page.reload();
    await expect(planner.eatValue(planner.mealCardByTitle('Tray Bake'))).toHaveText('1.5 por.');
    await expect(planner.cookValue(planner.mealCardByTitle('Tray Bake'))).toHaveText('2 portions (8 pcs)');
  });

  test('should keep the Eat Portions stepper on direct unit steps (1 piece, 50 g)', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    await createPlannerRecipe(page, plannerRecipePayload('Soup Mug', { unitConversions: { mlPerPortion: 300 } }));
    const planner = new MealPlanPage(page);
    await planner.goto();
    await startInMacroMode(page);

    await planner.openSlotDialog('supper');
    await planner.recipeRow('Soup Mug').click();

    const card = planner.mealCardByTitle('Soup Mug');
    await expect(card).toBeVisible();

    const eatValue = planner.eatValue(card);
    await expect(planner.eatUnitSelect(card).locator('option')).toHaveText(['por.', 'ml']);

    await planner.setEatUnit(card, 'ml');
    await expect(eatValue).toHaveText('300 ml');
    await planner.stepEatPortions(card, 'increase');
    await expect(eatValue).toHaveText('350 ml');
    await planner.stepEatPortions(card, 'decrease');
    await planner.stepEatPortions(card, 'decrease');
    await expect(eatValue).toHaveText('250 ml');

    // The stepper keeps stepping down in 50 ml steps (the disabled floor is one step, 50 ml).
    await planner.stepEatPortions(card, 'decrease');
    await expect(eatValue).toHaveText('200 ml');
  });
});
