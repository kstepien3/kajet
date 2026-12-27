import { expect, test } from './helpers/e2e-fixtures';
import {
  createMealPlanEntry,
  createPlannerRecipe,
  listMealPlanWeek,
  plannerRecipePayload,
} from './helpers/meal-plan.api';
import { MealPlanPage } from './helpers/meal-plan.page';
import { isoWeekStartString, todayLocalString } from './helpers/meal-plan-dates';
import { MealPlanSuggestionsPage } from './helpers/meal-plan-suggestions.page';

test.describe('Kajet Slice 5C - Compound Meal Swap converts to a Recipe entry and persists', () => {
  test('should convert a Compound Meal to a Recipe entry, clear components/label, and survive a reload', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const replacement = await createPlannerRecipe(
      page,
      plannerRecipePayload('Compound Replacement', { defaultSlots: ['supper'] })
    );

    const planner = new MealPlanPage(page);
    const suggestions = new MealPlanSuggestionsPage(page);
    await planner.goto();

    const today = todayLocalString();
    const compound = await createMealPlanEntry(page, {
      planDate: today,
      slot: 'supper',
      components: [
        {
          id: 'comp-1',
          label: 'Leftover Risotto',
          eatGrams: 150,
          stepGrams: 25,
          macrosPer100g: { kcal: 160, proteinG: 4, carbsG: 24, fatG: 5 },
        },
      ],
      cookPortions: 2,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    await planner.goto(today);
    const card = planner.compoundCards.filter({ hasText: 'Leftover Risotto' });
    await expect(card).toBeVisible();
    await expect(card.getByTestId('compound-badge')).toContainText('Compound meal (1)');

    await suggestions.openSwapFromCard(card, 'compound-card-swap');
    await expect(suggestions.suggestionRow('Compound Replacement')).toBeVisible();
    await suggestions.suggestionRow('Compound Replacement').click();

    await expect(planner.toastWith('Swapped to')).toBeVisible();
    await expect(planner.dialog).toHaveCount(0);
    await expect(planner.compoundCards).toHaveCount(0);
    await expect(planner.mealCardByTitle('Compound Replacement')).toBeVisible();

    const entries = await listMealPlanWeek(page, isoWeekStartString(today));
    const entry = entries.find(item => item.id === compound.id);
    expect(entry?.entryKind).toBe('recipe');
    expect(entry?.recipeId).toBe(replacement.id);
    expect(entry?.components).toBeNull();
    expect(entry?.customLabel).toBeNull();
    expect(entry?.cookPortions).toBe(2);
    expect(entry?.eatPortions).toBe(1);

    await page.reload();
    await expect(planner.compoundCards).toHaveCount(0);
    await expect(planner.mealCardByTitle('Compound Replacement')).toBeVisible();
  });
});
