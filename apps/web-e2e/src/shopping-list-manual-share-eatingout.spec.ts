import { type Page } from '@playwright/test';

import { expect, test } from './helpers/e2e-fixtures';
import { addDaysString, isoWeekStartString, todayLocalString } from './helpers/meal-plan-dates';
import { listMealPlanWeek } from './helpers/meal-plan.api';
import { MealPlanPage } from './helpers/meal-plan.page';
import { createShoppingRecipe, planRecipeOnDate } from './helpers/shopping-list.api';
import { ShoppingListPage } from './helpers/shopping-list.page';

/** Seeds the manual/share/Eating Out scenario: Pasta today plus Vinaigrette tomorrow. */
async function seedManualShareScenario(page: Page): Promise<void> {
  const today = todayLocalString();
  const pasta = await createShoppingRecipe(page, 'Pasta al Limone', [
    { name: 'Olive oil', quantity: 2, unit: 'tbsp', aisle: 'dry_goods' },
    { name: 'Spaghetti', quantity: 200, unit: 'g', aisle: 'dry_goods' },
    { name: 'Lemon', quantity: 2, unit: 'pcs', aisle: 'produce' },
  ]);
  const vinaigrette = await createShoppingRecipe(page, 'Mediterranean Vinaigrette', [
    { name: 'Olive oil', quantity: 1200, unit: 'ml', aisle: 'dry_goods' },
    { name: 'Cucumber', quantity: 1, unit: 'pcs', aisle: 'produce' },
  ]);
  await planRecipeOnDate(page, pasta, today);
  await planRecipeOnDate(page, vinaigrette, addDaysString(today, 1));
}

test.describe('Shopping List manual items, Share dialog & Eating Out badge sync', () => {
  test('should add, inline-edit, and delete a standalone manual item', async ({ page, signedInMember }) => {
    void signedInMember;
    await seedManualShareScenario(page);
    const list = new ShoppingListPage(page);
    await list.goto();
    await expect(list.itemRows).toHaveCount(4);

    // Add through the docked quick bar: a new Household aisle card appears.
    await list.addManualItem({ name: 'Dish soap', aisle: 'household' });
    await expect(list.toastWith('Added to your shopping list')).toBeVisible();
    await expect(list.aisleCard('household')).toBeVisible();
    const dishSoap = list.itemRow('Dish soap');
    await expect(dishSoap.getByTestId('item-quantity')).toHaveText('1 pcs');
    await expect(list.itemRows).toHaveCount(5);

    // Inline edit: the quick bar switches to edit mode with a cancel affordance prefilled.
    await dishSoap.getByTestId('item-edit').click();
    await expect(list.quickCancelButton).toBeVisible();
    await expect(list.quickNameInput).toHaveValue('Dish soap');
    await list.quickQuantityInput.fill('2');
    await list.quickSubmitButton.click();
    await expect(list.toastWith('Item updated')).toBeVisible();
    await expect(list.itemRow('Dish soap').getByTestId('item-quantity')).toHaveText('2 pcs');

    // Delete removes the row and its aisle card.
    await list.itemRow('Dish soap').getByTestId('item-delete').click();
    await expect(list.itemRow('Dish soap')).toHaveCount(0);
    await expect(list.aisleCard('household')).toHaveCount(0);
    await expect(list.itemRows).toHaveCount(4);
  });

  test('should export aisle-grouped plain text, toggle checked items, and copy it', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    await seedManualShareScenario(page);
    const list = new ShoppingListPage(page);
    await list.goto();

    // Check one item so the default exclusion has something to drop.
    await list.itemRow('Cucumber').getByTestId('item-check').click();
    await expect(list.shoppingBadge).toHaveText('3');

    await list.shareButton.click();
    await expect(list.shareDialog).toBeVisible();

    // Default preview: aisle-grouped plain text without the checked item.
    await expect(list.sharePreview).toContainText('Shopping List');
    await expect(list.sharePreview).toContainText('Produce');
    await expect(list.sharePreview).toContainText('- Lemon — 2 pcs');
    await expect(list.sharePreview).toContainText('Dry goods');
    await expect(list.sharePreview).toContainText('- Olive oil — 1.2 l');
    await expect(list.sharePreview).toContainText('- Spaghetti — 200 g');
    await expect(list.sharePreview).not.toContainText('Cucumber');

    // The switch immediately adds checked items to the live preview.
    await list.includeCheckedSwitch.click();
    await expect(list.includeCheckedSwitch).toHaveAttribute('aria-checked', 'true');
    await expect(list.sharePreview).toContainText('- Cucumber — 1 pcs');

    // Copy writes the current preview to the clipboard with a confirmation toast.
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await list.copyButton.click();
    await expect(list.toastWith('Shopping list copied to clipboard')).toBeVisible();
    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toContain('Shopping List');
    expect(clipboardText).toContain('- Cucumber — 1 pcs');

    // The Web Share action stays hidden when the browser has no navigator.share.
    const webShareSupported = await page.evaluate(() => typeof navigator.share === 'function');
    if (!webShareSupported) {
      await expect(list.sendButton).toHaveCount(0);
    }
  });

  test('should update the Shopping badge silently after toggling Eating Out on the planner', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    await seedManualShareScenario(page);
    const list = new ShoppingListPage(page);
    await list.goto();
    await expect(list.shoppingBadge).toHaveText('4');

    // Jump to the planner without touching the Shopping List route.
    await page.getByTestId('desktop-nav-meal-plan').click();
    const planner = new MealPlanPage(page);
    const pastaCard = planner.mealCardByTitle('Pasta al Limone');
    await expect(pastaCard).toBeVisible();

    await pastaCard.getByTestId('meal-more-button').click();
    await pastaCard.getByTestId('meal-more-eating-out').click();
    await expect(pastaCard.getByTestId('meal-card-eating-out-note')).toBeVisible();

    // The dropped pasta ingredients leave the list and the AppShell badge follows silently.
    await expect(list.shoppingBadge).toHaveText('2');

    const today = todayLocalString();
    const entries = await listMealPlanWeek(page, isoWeekStartString(today));
    const todayEntry = entries.find(entry => entry.planDate === today);
    expect(todayEntry?.eatingOut).toBe(true);
  });
});
