import { type Page } from '@playwright/test';

import { expect, test } from './helpers/e2e-fixtures';
import { addDaysString, todayLocalString } from './helpers/meal-plan-dates';
import { createShoppingRecipe, planRecipeOnDate } from './helpers/shopping-list.api';
import { ShoppingListPage } from './helpers/shopping-list.page';

/**
 * Seeds the day-selection + pantry scenario: Pasta planned on today and tomorrow plus a
 * today-only Baguette entry (so deselecting today prunes unchecked leftovers), an `isStaple`
 * recipe that seeds the Sea Salt Pantry Staple, and meals on day 8/day 9 beyond the default
 * rolling window.
 */
async function seedDaysAndPantryScenario(page: Page): Promise<void> {
  const today = todayLocalString();
  const pasta = await createShoppingRecipe(page, 'Pasta al Limone', [
    { name: 'Olive oil', quantity: 2, unit: 'tbsp', aisle: 'dry_goods' },
    { name: 'Spaghetti', quantity: 200, unit: 'g', aisle: 'dry_goods' },
    { name: 'Lemon', quantity: 2, unit: 'pcs', aisle: 'produce' },
  ]);
  await createShoppingRecipe(page, 'Herb Butter Toast', [
    { name: 'Butter', quantity: 50, unit: 'g', aisle: 'dairy' },
    { name: 'Sea salt', quantity: 5, unit: 'g', aisle: 'spices', isStaple: true },
  ]);
  const baguetteToast = await createShoppingRecipe(page, 'Buttered Toast', [
    { name: 'Baguette', quantity: 1, unit: 'pcs', aisle: 'bakery' },
  ]);
  const avocadoToast = await createShoppingRecipe(page, 'Avocado Toast', [
    { name: 'Avocado', quantity: 2, unit: 'pcs', aisle: 'produce' },
  ]);
  const berrySmoothie = await createShoppingRecipe(page, 'Berry Smoothie', [
    { name: 'Berries', quantity: 150, unit: 'g', aisle: 'frozen' },
  ]);

  await planRecipeOnDate(page, pasta, today);
  await planRecipeOnDate(page, pasta, addDaysString(today, 1));
  await planRecipeOnDate(page, baguetteToast, today);
  await planRecipeOnDate(page, avocadoToast, addDaysString(today, 7), { slot: 'breakfast' });
  await planRecipeOnDate(page, berrySmoothie, addDaysString(today, 8), { slot: 'breakfast' });
}

test.describe('Shopping List day selection, week paging & Pantry Staples', () => {
  test('should toggle day cards, keep checked items at the aisle bottom, and page beyond the default window', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    await seedDaysAndPantryScenario(page);
    const list = new ShoppingListPage(page);
    const today = todayLocalString();
    await list.goto();

    // The default window starts at today: `<` is disabled and all 7 days are selected.
    await expect(list.dayCells).toHaveCount(7);
    await expect(list.weekPrevious).toBeDisabled();
    await expect(list.daysSelectedChip).toHaveCount(0);
    await expect(list.itemRow('Olive oil').getByTestId('item-quantity')).toHaveText('60 ml');
    await expect(list.itemRow('Baguette')).toHaveCount(1);
    await expect(list.shoppingBadge).toHaveText('4');
    // Day 8 is outside the default window.
    await expect(list.itemRow('Avocado')).toHaveCount(0);

    // Checking an item drops the to-buy count; unchecked day-8 leftovers stay out.
    await list.itemRow('Spaghetti').getByTestId('item-check').click();
    await expect(list.itemRow('Spaghetti').getByTestId('item-check')).toBeChecked();
    await expect(list.itemRow('Spaghetti').getByTestId('item-name')).toHaveCSS('text-decoration-line', 'line-through');
    await expect(list.shoppingBadge).toHaveText('3');

    // Toggling off today's card prunes its unchecked leftovers while the checked row stays.
    await list.dayCell(today).click();
    await expect(list.daysSelectedChip).toHaveText('6 days selected');
    await expect(list.toBuyCount).toHaveText('2');
    await expect(list.shoppingBadge).toHaveText('2');
    await expect(list.itemRow('Baguette')).toHaveCount(0);
    await expect(list.aisleCard('bakery')).toHaveCount(0);
    await expect(list.itemRow('Olive oil').getByTestId('item-quantity')).toHaveText('30 ml');
    await expect(list.itemRow('Spaghetti')).toBeVisible();
    await expect(list.itemRow('Spaghetti').getByTestId('item-check')).toBeChecked();

    // Checked rows sink to the bottom of their aisle card.
    const dryGoodsRows = list.aisleRows('dry_goods').getByTestId('shopping-item-row');
    await expect(dryGoodsRows).toHaveCount(2);
    await expect(dryGoodsRows.nth(0)).toContainText('Olive oil');
    await expect(dryGoodsRows.nth(1)).toContainText('Spaghetti');

    // Page forward: `<` re-enables, and days 8 + 9 join the selection (> 7 days selected).
    const day8 = addDaysString(today, 7);
    const day9 = addDaysString(today, 8);
    await list.weekNext.click();
    await expect(list.weekPrevious).toBeEnabled();

    await list.dayCell(day8).click();
    await expect(list.dayCell(day8)).toHaveAttribute('aria-pressed', 'true');
    await expect(list.daysSelectedChip).toHaveText('7 days selected');
    await expect(list.itemRow('Avocado').getByTestId('item-quantity')).toHaveText('2 pcs');

    await list.dayCell(day9).click();
    await expect(list.daysSelectedChip).toHaveText('8 days selected');
    await expect(list.aisleCard('frozen')).toBeVisible();
    await expect(list.itemRow('Berries').getByTestId('item-quantity')).toHaveText('150 g');
  });

  test('should manage Pantry Staples with add-to-list increments and last-bought/low states', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    await seedDaysAndPantryScenario(page);
    const list = new ShoppingListPage(page);
    await list.goto();

    // Collapsed by default; the header carries the staple count.
    await expect(list.pantryToggle).toContainText('Check if you have at home (Pantry · 1)');
    await expect(list.pantryToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(list.pantryBody).toHaveCount(0);

    await list.pantryToggle.click();
    await expect(list.pantryBody).toBeVisible();
    await expect(list.pantryToggle).toHaveAttribute('aria-expanded', 'true');

    // The recipe-seeded Sea Salt staple: default re-add quantity, never bought, no badges.
    const seaSalt = list.stapleRow('Sea salt');
    await expect(seaSalt.getByTestId('pantry-staple-aisle')).toHaveText('Spices');
    await expect(seaSalt.getByTestId('pantry-staple-quantity')).toHaveText('1 pcs');
    await expect(seaSalt.getByTestId('pantry-last-bought')).toHaveText('Never bought');
    await expect(seaSalt.getByTestId('pantry-low-stock')).toHaveCount(0);
    await expect(seaSalt.getByTestId('pantry-on-list')).toHaveCount(0);

    // Add a staple through the Signal Forms dialog.
    await list.pantryAddStaple.click();
    await expect(page.getByRole('dialog')).toContainText('Add pantry staple');
    await list.stapleNameInput.fill('Breadcrumbs');
    await list.stapleAisleSelect.selectOption('dry_goods');
    await list.stapleQuantityInput.fill('2');
    await list.stapleUnitSelect.selectOption('g');
    await list.stapleSaveButton.click();
    await expect(list.toastWith('Pantry staple added')).toBeVisible();
    await expect(list.stapleForm).toBeHidden();

    const breadcrumbs = list.stapleRow('Breadcrumbs');
    await expect(breadcrumbs.getByTestId('pantry-staple-aisle')).toHaveText('Dry goods');
    await expect(breadcrumbs.getByTestId('pantry-staple-quantity')).toHaveText('2 g');

    // Edit it: the form prefills, the new default quantity lands on the row.
    await breadcrumbs.getByTestId('pantry-edit-staple').click();
    await expect(list.stapleNameInput).toHaveValue('Breadcrumbs');
    await list.stapleQuantityInput.fill('3');
    await list.stapleSaveButton.click();
    await expect(list.toastWith('Pantry staple updated')).toBeVisible();
    await expect(list.stapleRow('Breadcrumbs').getByTestId('pantry-staple-quantity')).toHaveText('3 g');

    // Delete it behind the confirmation dialog.
    await list.stapleRow('Breadcrumbs').getByTestId('pantry-delete-staple').click();
    await expect(page.getByRole('dialog')).toContainText('Breadcrumbs');
    await list.deleteConfirmButton.click();
    await expect(list.toastWith('Pantry staple deleted')).toBeVisible();
    await expect(list.stapleRow('Breadcrumbs')).toHaveCount(0);

    // + Add to list creates the manual row and flags the staple low with an on-list badge.
    await seaSalt.getByTestId('pantry-add-to-list').click();
    await expect(list.toastWith('Added “Sea salt” to your shopping list')).toBeVisible();
    await expect(list.aisleCard('spices')).toBeVisible();
    await expect(list.itemRow('Sea salt').getByTestId('item-quantity')).toHaveText('1 pcs');
    await expect(seaSalt.getByTestId('pantry-low-stock')).toHaveText('Low');
    await expect(seaSalt.getByTestId('pantry-on-list')).toHaveText('On list · 1 pcs');

    // A second tap increments the same row instead of duplicating it.
    await seaSalt.getByTestId('pantry-add-to-list').click();
    await expect(list.itemRow('Sea salt')).toHaveCount(1);
    await expect(list.itemRow('Sea salt').getByTestId('item-quantity')).toHaveText('2 pcs');
    await expect(seaSalt.getByTestId('pantry-on-list')).toHaveText('On list · 2 pcs');

    // Checking the row records last-bought and clears the low + on-list state.
    const boughtLabel = `Last bought: ${new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date())}`;
    await list.itemRow('Sea salt').getByTestId('item-check').click();
    await expect(list.itemRow('Sea salt').getByTestId('item-check')).toBeChecked();
    await expect(seaSalt.getByTestId('pantry-low-stock')).toHaveCount(0);
    await expect(seaSalt.getByTestId('pantry-on-list')).toHaveCount(0);
    await expect(seaSalt.getByTestId('pantry-last-bought')).toHaveText(boughtLabel);

    // Unchecking flags the staple low again without touching the timestamp.
    await list.itemRow('Sea salt').getByTestId('item-check').click();
    await expect(seaSalt.getByTestId('pantry-low-stock')).toHaveText('Low');
    await expect(seaSalt.getByTestId('pantry-last-bought')).toHaveText(boughtLabel);
  });
});
