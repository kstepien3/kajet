import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import type { Locator, Page } from '@playwright/test';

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

// Slice 5 parity captures live next to the audit's other live shots (gitignored folder).
const SHOT_DIR = resolve(__dirname, '../../../docs/reference/screenshots/live');

const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;

/** The rendered page must never scroll horizontally at the given viewport. */
async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Waits out the zen dialog's 0.2s open transition so the capture is not mid-animation. */
async function expectDialogSettled(dialog: Locator): Promise<void> {
  await expect
    .poll(() =>
      dialog.evaluate(element => {
        const host = element.closest('dialog') ?? element;
        return getComputedStyle(host).opacity;
      })
    )
    .toBe('1');
}

for (const viewport of VIEWPORTS) {
  test.describe(`Kajet Slice 5C - Visual parity at ${viewport.name} ${viewport.width}px`, () => {
    test('should render the Suggest Day dialog and the over-limit MacroFooter without overflow, in light and dark', async ({
      page,
      signedInMember,
    }) => {
      void signedInMember;
      mkdirSync(SHOT_DIR, { recursive: true });
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      const feast = await createPlannerRecipe(
        page,
        plannerRecipePayload('Feast Platter', {
          macros: { kcal: 1300, proteinG: 60, carbsG: 100, fatG: 70 },
          defaultSlots: ['lunch_dinner'],
        })
      );
      const pancakes = await createPlannerRecipe(
        page,
        plannerRecipePayload('Family Pancakes', {
          macros: { kcal: 350, proteinG: 12, carbsG: 55, fatG: 9 },
          defaultSlots: ['breakfast'],
        })
      );
      const salad = await createPlannerRecipe(
        page,
        plannerRecipePayload('Garden Salad', {
          macros: { kcal: 250, proteinG: 8, carbsG: 20, fatG: 12 },
          defaultSlots: ['supper'],
        })
      );
      // A fourth owned Recipe lets Replace full day preview all four Meal Slots.
      await createPlannerRecipe(
        page,
        plannerRecipePayload('Night Cake', {
          macros: { kcal: 400, proteinG: 6, carbsG: 60, fatG: 16 },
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
        slot: 'breakfast',
        recipeId: pancakes.id,
        cookPortions: 1,
        eatPortions: 1,
        eatUnit: 'portion',
        eatingOut: false,
        saveQuickAsProduct: false,
      });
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
        recipeId: salad.id,
        cookPortions: 1,
        eatPortions: 1,
        eatUnit: 'portion',
        eatingOut: false,
        saveQuickAsProduct: false,
      });

      await planner.goto(today);
      await expect(planner.macroFooterLighterStrip).toBeVisible();
      await expectNoHorizontalOverflow(page);

      // The over-limit footer on its own and the full light planner, both with the dialog still closed.
      await planner.macroFooter.screenshot({
        path: `${SHOT_DIR}/5c-macro-footer-over-limit-${viewport.name}.png`,
      });
      await page.screenshot({ path: `${SHOT_DIR}/5c-planner-${viewport.name}-light.png`, fullPage: true });

      const lightBackground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

      const preview = suggestions.waitForSuggestedDayResponse();
      await suggestions.openSuggestDayDialog();
      await preview;
      await expect(suggestions.suggestDayDialog).toBeVisible();
      await expect(suggestions.suggestDayModeToggle).toBeVisible();
      await expect(suggestions.suggestDayRows).toHaveCount(4);
      await expectNoHorizontalOverflow(page);
      await expectDialogSettled(suggestions.suggestDayDialog);
      await page.screenshot({ path: `${SHOT_DIR}/5c-suggest-day-dialog-${viewport.name}.png` });
      await suggestions.closeDialog();
      await expect(planner.dialog).toHaveCount(0);

      // Dark theme through the Profile appearance radios: light-dark() tokens must repaint.
      await page.goto('/profile');
      const darkRadio = page.getByRole('radio', { name: 'Dark', exact: true });
      await darkRadio.click();
      await expect(darkRadio).toHaveAttribute('aria-checked', 'true');
      await planner.goto();
      await expect(planner.dayHeading).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('dark');
      await expect
        .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
        .not.toBe(lightBackground);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({ path: `${SHOT_DIR}/5c-planner-${viewport.name}-dark.png`, fullPage: true });
    });
  });
}
