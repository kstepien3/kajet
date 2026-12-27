import type { Page } from '@playwright/test';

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

/** Resolves a CSS color token through the live theme so the assertion follows `light-dark()`. */
async function resolvedTokenColor(page: Page, token: string): Promise<string> {
  return page.evaluate(variable => {
    const probe = document.createElement('span');
    probe.style.color = `var(${variable})`;
    document.body.append(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  }, token);
}

const VIEWPORTS = [
  { name: 'desktop 1440px', width: 1440, height: 900 },
  { name: 'mobile 390px', width: 390, height: 844 },
] as const;

for (const viewport of VIEWPORTS) {
  test.describe(`Kajet Slice 5C - Over-limit MacroFooter Lighter Swap at ${viewport.name}`, () => {
    test('should retarget via the select, offer a sage goal-fit swap and a (1 portion) self-reduction, and drop below goal', async ({
      page,
      signedInMember,
    }) => {
      void signedInMember;
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      const feast = await createPlannerRecipe(
        page,
        plannerRecipePayload('Feast Platter', {
          macros: { kcal: 1300, proteinG: 60, carbsG: 100, fatG: 70 },
          defaultSlots: ['lunch_dinner'],
        })
      );
      const broth = await createPlannerRecipe(
        page,
        plannerRecipePayload('Light Broth', {
          macros: { kcal: 300, proteinG: 10, carbsG: 30, fatG: 8 },
          defaultSlots: ['supper'],
        })
      );
      const mid = await createPlannerRecipe(
        page,
        plannerRecipePayload('Mid Bowl', {
          macros: { kcal: 900, proteinG: 30, carbsG: 90, fatG: 25 },
          defaultSlots: ['breakfast'],
        })
      );

      const planner = new MealPlanPage(page);
      const suggestions = new MealPlanSuggestionsPage(page);
      await planner.goto();
      await startInMacroMode(page, DEFAULT_GOALS);

      const today = todayLocalString();
      const feastEntry = await createMealPlanEntry(page, {
        planDate: today,
        slot: 'lunch_dinner',
        recipeId: feast.id,
        cookPortions: 2,
        eatPortions: 2,
        eatUnit: 'portion',
        eatingOut: false,
        saveQuickAsProduct: false,
      });
      const midEntry = await createMealPlanEntry(page, {
        planDate: today,
        slot: 'breakfast',
        recipeId: mid.id,
        cookPortions: 1,
        eatPortions: 1,
        eatUnit: 'portion',
        eatingOut: false,
        saveQuickAsProduct: false,
      });

      await planner.goto(today);
      await expect(planner.mealCardByTitle('Feast Platter')).toBeVisible();
      await expect(planner.macroBarValue('kcal')).toHaveText('3,500/2,000');

      // The real over-limit state exposes the recovery trigger in the MacroFooter.
      await expect(planner.macroFooterLighterStrip).toBeVisible();
      await expect(planner.macroFooterLighterStrip).toContainText('over goal');
      await expect(planner.macroFooterLighterStrip).toContainText('Suggest lighter');

      await planner.macroFooterLighterStrip.click();
      await expect(suggestions.swapSuggestDialog).toBeVisible();
      await expect(suggestions.swapSuggestCalloutTitle).toHaveText('Feast Platter');
      await expect(suggestions.swapSuggestCalloutKcal).toHaveText(
        'Currently: 2,600 kcal · need to cut at least 1,500 kcal'
      );

      // Descending kcalSaved: Light Broth (-2,300), Mid Bowl (-1,700), then the (1 portion) self-reduction.
      await expect(suggestions.swapSuggestRows).toHaveCount(3);
      const rows = await suggestions.suggestionRowTexts();
      expect(rows[0]).toContain('Light Broth');
      expect(rows[1]).toContain('Mid Bowl');
      expect(rows[2]).toContain('Feast Platter');
      expect(rows[2]).toContain('(1 portion)');

      const sage = await resolvedTokenColor(page, '--sage');
      const brothBadge = suggestions.suggestionRow('Light Broth').getByTestId('swap-suggest-savings');
      await expect(brothBadge).toContainText('2,300 kcal');
      expect(await brothBadge.evaluate(element => getComputedStyle(element).color)).toBe(sage);

      const selfBadge = suggestions.suggestionRow('(1 portion)').getByTestId('swap-suggest-savings');
      await expect(selfBadge).toContainText('1,300 kcal');
      expect(await selfBadge.evaluate(element => getComputedStyle(element).color)).not.toBe(sage);

      // The <select> retargets to the other active Recipe entry and re-fetches its candidates.
      await suggestions.selectLighterTarget(midEntry.id);
      await expect(suggestions.swapSuggestCalloutTitle).toHaveText('Mid Bowl');
      await expect(suggestions.swapSuggestCalloutKcal).toHaveText(
        'Currently: 900 kcal · need to cut at least 1,500 kcal'
      );
      await expect(suggestions.swapSuggestRows).toHaveCount(1);
      await expect(suggestions.suggestionRow('Light Broth')).toBeVisible();

      await suggestions.selectLighterTarget(feastEntry.id);
      await expect(suggestions.swapSuggestRows).toHaveCount(3);

      // Applying the goal-fit swap keeps Cook Portions, resets Eat Portions, and drops the day below goal.
      await suggestions.suggestionRow('Light Broth').click();
      await expect(planner.toastWith('Swapped to')).toBeVisible();
      await expect(planner.dialog).toHaveCount(0);
      await expect(planner.macroBarValue('kcal')).toHaveText('1,200/2,000');
      await expect(planner.macroFooterLighterStrip).toHaveCount(0);

      const swapped = planner.mealCardByTitle('Light Broth');
      await expect(swapped).toBeVisible();
      await expect(planner.cookValue(swapped)).toHaveText('2 portions');
      await expect(planner.eatValue(swapped)).toHaveText('1 por.');

      const entries = await listMealPlanWeek(page, isoWeekStartString(today));
      const entry = entries.find(item => item.id === feastEntry.id);
      expect(entry?.recipeId).toBe(broth.id);
      expect(entry?.cookPortions).toBe(2);
      expect(entry?.eatPortions).toBe(1);
    });
  });
}
