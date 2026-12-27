import { expect, test } from './helpers/e2e-fixtures';
import {
  createMealPlanEntry,
  createPlannerRecipe,
  DEFAULT_GOALS,
  listMealPlanWeek,
  plannerRecipePayload,
  startInMacroMode,
} from './helpers/meal-plan.api';
import { MealPlanPage } from './helpers/meal-plan.page';
import { isoWeekStartString, todayLocalString } from './helpers/meal-plan-dates';
import { MealPlanSuggestionsPage } from './helpers/meal-plan-suggestions.page';

const DAY_RECIPES = [
  { title: 'Sunny Oats', kcal: 350, slot: 'breakfast' },
  { title: 'Garden Salad', kcal: 250, slot: 'lunch_dinner' },
  { title: 'Hearty Stew', kcal: 600, slot: 'supper' },
  { title: 'Berry Snack', kcal: 150, slot: 'snack_other' },
  { title: 'Extra Toast', kcal: 200, slot: 'breakfast' },
  { title: 'Night Cake', kcal: 400, slot: 'supper' },
] as const;

test.describe('Kajet Slice 5C - Suggest Day preview, Shuffle, Fill empty, Replace full day', () => {
  test('should preview a full day, Shuffle with a new seed, apply the exact previewed picks, and persist across reload', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    for (const recipe of DAY_RECIPES) {
      await createPlannerRecipe(
        page,
        plannerRecipePayload(recipe.title, {
          macros: { kcal: recipe.kcal, proteinG: 20, carbsG: 30, fatG: 10 },
          defaultSlots: [recipe.slot],
        })
      );
    }

    const planner = new MealPlanPage(page);
    const suggestions = new MealPlanSuggestionsPage(page);
    await planner.goto();
    await startInMacroMode(page, DEFAULT_GOALS);

    const previewPromise = suggestions.waitForSuggestedDayResponse();
    await suggestions.openSuggestDayDialog();
    const preview = await previewPromise;

    await expect(suggestions.suggestDayDialog).toBeVisible();
    // An empty day has no occupied slots, so the mode toggle stays hidden.
    await expect(suggestions.suggestDayModeToggle).toHaveCount(0);
    await expect(suggestions.suggestDayRows).toHaveCount(4);
    await expect(suggestions.suggestDayDialog.getByText('Suggested day total')).toBeVisible();
    await expect(suggestions.suggestDayApply).toContainText('Apply full day');
    expect(preview.picks).toHaveLength(4);

    // Shuffle re-fetches the preview with an incremented seed.
    const shuffledSeed = suggestions.waitForSuggestedDaySeed();
    await suggestions.shuffleSuggestedDay();
    expect(await shuffledSeed).toBe(1);
    await expect(suggestions.suggestDayRows).toHaveCount(4);

    // Apply posts exactly the previewed { slot, recipeId }[] list.
    const applyPicks = suggestions.waitForSuggestedDayApplyPicks();
    await suggestions.suggestDayApply.click();
    expect(await applyPicks).toEqual(preview.picks.map(pick => ({ slot: pick.slot, recipeId: pick.recipeId })));

    await expect(planner.toastWith('Suggested day applied')).toBeVisible();
    await expect(planner.dialog).toHaveCount(0);
    for (const pick of preview.picks) {
      await expect(planner.slotSection(pick.slot).getByTestId('meal-card-title')).toHaveText(pick.title);
    }

    const today = todayLocalString();
    const entries = await listMealPlanWeek(page, isoWeekStartString(today));
    expect(entries).toHaveLength(4);
    for (const pick of preview.picks) {
      const entry = entries.find(item => item.planDate === today && item.slot === pick.slot);
      expect(entry?.recipeId).toBe(pick.recipeId);
      expect(entry?.cookPortions).toBe(2);
      expect(entry?.eatPortions).toBe(1);
    }

    await page.reload();
    await expect(planner.mealCards).toHaveCount(4);
  });

  test('should fill only the empty slots and preserve the existing entries', async ({ page, signedInMember }) => {
    void signedInMember;
    for (const recipe of DAY_RECIPES) {
      await createPlannerRecipe(
        page,
        plannerRecipePayload(recipe.title, {
          macros: { kcal: recipe.kcal, proteinG: 20, carbsG: 30, fatG: 10 },
          defaultSlots: [recipe.slot],
        })
      );
    }
    const kept = await createPlannerRecipe(
      page,
      plannerRecipePayload('Kept Sunrise', {
        macros: { kcal: 320, proteinG: 18, carbsG: 40, fatG: 8 },
        defaultSlots: ['breakfast'],
      })
    );

    const planner = new MealPlanPage(page);
    const suggestions = new MealPlanSuggestionsPage(page);
    await planner.goto();
    await startInMacroMode(page, DEFAULT_GOALS);

    const today = todayLocalString();
    const keptEntry = await createMealPlanEntry(page, {
      planDate: today,
      slot: 'breakfast',
      recipeId: kept.id,
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    });

    await planner.goto(today);
    const previewPromise = suggestions.waitForSuggestedDayResponse();
    await suggestions.openSuggestDayDialog();
    await previewPromise;

    // The occupied breakfast slot reveals the Replace/Fill toggle.
    await expect(suggestions.suggestDayModeToggle).toBeVisible();
    await expect(suggestions.suggestDayRows).toHaveCount(4);

    const fillPreviewPromise = suggestions.waitForSuggestedDayResponse();
    await suggestions.selectSuggestDayMode('fill_empty');
    const fillPreview = await fillPreviewPromise;

    await expect(suggestions.suggestDayRows).toHaveCount(3);
    await expect(suggestions.suggestDayApply).toContainText('Fill empty slots');
    expect(fillPreview.picks).toHaveLength(3);
    expect(fillPreview.picks.map(pick => pick.slot)).not.toContain('breakfast');
    expect(fillPreview.picks.map(pick => pick.recipeId)).not.toContain(kept.id);
    await expect(suggestions.suggestDayRowWithTitle('Breakfast')).toHaveCount(0);
    await expect(planner.mealCardByTitle('Kept Sunrise')).toBeVisible();

    const applyPicks = suggestions.waitForSuggestedDayApplyPicks();
    await suggestions.suggestDayApply.click();
    expect(await applyPicks).toEqual(fillPreview.picks.map(pick => ({ slot: pick.slot, recipeId: pick.recipeId })));

    await expect(planner.toastWith('Suggested day applied')).toBeVisible();
    await expect(planner.dialog).toHaveCount(0);
    await expect(planner.mealCardByTitle('Kept Sunrise')).toBeVisible();

    const entries = await listMealPlanWeek(page, isoWeekStartString(today));
    expect(entries).toHaveLength(4);
    const keptAfter = entries.find(item => item.id === keptEntry.id);
    expect(keptAfter?.recipeId).toBe(kept.id);
    expect(keptAfter?.slot).toBe('breakfast');

    await page.reload();
    await expect(planner.mealCards).toHaveCount(4);
    await expect(planner.mealCardByTitle('Kept Sunrise')).toBeVisible();
  });

  test('should note the all-filled state in Fill mode and replace the full day on Apply', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const recipeIds: string[] = [];
    for (const recipe of DAY_RECIPES) {
      const created = await createPlannerRecipe(
        page,
        plannerRecipePayload(recipe.title, {
          macros: { kcal: recipe.kcal, proteinG: 20, carbsG: 30, fatG: 10 },
          defaultSlots: [recipe.slot],
        })
      );
      recipeIds.push(created.id);
    }

    const planner = new MealPlanPage(page);
    const suggestions = new MealPlanSuggestionsPage(page);
    await planner.goto();
    await startInMacroMode(page, DEFAULT_GOALS);

    const today = todayLocalString();
    const slots = ['breakfast', 'lunch_dinner', 'supper', 'snack_other'] as const;
    for (const [index, slot] of slots.entries()) {
      await createMealPlanEntry(page, {
        planDate: today,
        slot,
        recipeId: recipeIds[index],
        cookPortions: 1,
        eatPortions: 1,
        eatUnit: 'portion',
        eatingOut: false,
        saveQuickAsProduct: false,
      });
    }

    await planner.goto(today);
    const previewPromise = suggestions.waitForSuggestedDayResponse();
    await suggestions.openSuggestDayDialog();
    await previewPromise;

    await expect(suggestions.suggestDayModeToggle).toBeVisible();
    await expect(suggestions.suggestDayRows).toHaveCount(4);

    // Fill empty with every slot occupied: clear note and disabled Apply.
    const fillPreviewPromise = suggestions.waitForSuggestedDayResponse();
    await suggestions.selectSuggestDayMode('fill_empty');
    await fillPreviewPromise;
    await expect(suggestions.suggestDayAllFilledNote).toBeVisible();
    await expect(suggestions.suggestDayApply).toBeDisabled();

    // Back to Replace full day: the note clears and the four-slot preview returns.
    const replacePreviewPromise = suggestions.waitForSuggestedDayResponse();
    await suggestions.selectSuggestDayMode('replace');
    const replacePreview = await replacePreviewPromise;
    await expect(suggestions.suggestDayAllFilledNote).toHaveCount(0);
    await expect(suggestions.suggestDayApply).toBeEnabled();
    await expect(suggestions.suggestDayRows).toHaveCount(4);

    const applyPicks = suggestions.waitForSuggestedDayApplyPicks();
    await suggestions.suggestDayApply.click();
    expect(await applyPicks).toEqual(replacePreview.picks.map(pick => ({ slot: pick.slot, recipeId: pick.recipeId })));

    await expect(planner.toastWith('Suggested day applied')).toBeVisible();
    const entries = await listMealPlanWeek(page, isoWeekStartString(today));
    expect(entries).toHaveLength(4);
    for (const pick of replacePreview.picks) {
      const entry = entries.find(item => item.planDate === today && item.slot === pick.slot);
      expect(entry?.recipeId).toBe(pick.recipeId);
    }
  });
});
