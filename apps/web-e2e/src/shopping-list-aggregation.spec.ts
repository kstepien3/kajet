import { type Page } from '@playwright/test';

import { expect, test } from './helpers/e2e-fixtures';
import { addDaysString, todayLocalString } from './helpers/meal-plan-dates';
import { createShoppingRecipe, planCompoundMealOnDate, planRecipeOnDate } from './helpers/shopping-list.api';
import { ShoppingListPage } from './helpers/shopping-list.page';

/**
 * Seeds the full aggregation scenario through the API: six recipes across overlapping units
 * (`tbsp` + `ml` olive oil, `g` milk), one `isStaple` ingredient that seeds a Pantry Staple on
 * write, one Compound Meal, and seven Meal Plan Entries — one of them flagged Eating Out —
 * inside the default 7-day window.
 */
async function seedAggregationScenario(page: Page): Promise<void> {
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
  const latte = await createShoppingRecipe(page, 'Golden Milk Latte', [
    { name: 'Milk', quantity: 400, unit: 'g', aisle: 'dairy' },
    { name: 'Turmeric', quantity: 1, unit: 'tsp', aisle: 'spices' },
  ]);
  const smoothie = await createShoppingRecipe(page, 'Banana Protein Smoothie', [
    { name: 'Milk', quantity: 800, unit: 'g', aisle: 'dairy' },
    { name: 'Banana', quantity: 2, unit: 'pcs', aisle: 'produce' },
  ]);
  const butterToast = await createShoppingRecipe(page, 'Herb Butter Toast', [
    { name: 'Butter', quantity: 50, unit: 'g', aisle: 'dairy' },
    { name: 'Sea salt', quantity: 5, unit: 'g', aisle: 'spices', isStaple: true },
  ]);
  const tacos = await createShoppingRecipe(page, 'Street Tacos', [
    { name: 'Tortilla', quantity: 4, unit: 'pcs', aisle: 'bakery' },
    { name: 'Taco seasoning', quantity: 2, unit: 'tbsp', aisle: 'spices' },
  ]);

  await planRecipeOnDate(page, pasta, today);
  await planRecipeOnDate(page, vinaigrette, addDaysString(today, 1));
  await planRecipeOnDate(page, latte, addDaysString(today, 2));
  await planRecipeOnDate(page, smoothie, addDaysString(today, 3));
  await planRecipeOnDate(page, butterToast, addDaysString(today, 4));
  await planRecipeOnDate(page, tacos, addDaysString(today, 5), { eatingOut: true });
  await planCompoundMealOnDate(page, addDaysString(today, 6), [{ label: 'Hummus dip', eatGrams: 200, aisle: 'other' }]);
}

test.describe('Shopping List aggregation, merged sources & manual contributions', () => {
  test('should group planned ingredients by aisle, merge tbsp into litres, and hide Eating Out and empty aisles', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    await seedAggregationScenario(page);
    const list = new ShoppingListPage(page);
    await list.goto();

    await expect(list.title).toHaveText('Shopping List');
    await expect(list.summary).toContainText('7 planned meals');
    await expect(list.toBuyCount).toHaveText('9');
    await expect(list.shoppingBadge).toHaveText('9');
    await expect(list.itemRows).toHaveCount(9);

    // Aisle grouping with empty aisles hidden; the Eating Out entry contributes nothing, while the
    // Compound Meal's grams-fallback component lands in the `other` aisle.
    await expect(list.aisleCard('produce')).toBeVisible();
    await expect(list.aisleCard('dairy')).toBeVisible();
    await expect(list.aisleCard('dry_goods')).toBeVisible();
    await expect(list.aisleCard('spices')).toBeVisible();
    await expect(list.aisleCard('other')).toBeVisible();
    for (const aisle of ['meat_fish', 'bakery', 'frozen', 'beverages', 'household'] as const) {
      await expect(list.aisleCard(aisle)).toHaveCount(0);
    }
    await expect(list.itemRow('Tortilla')).toHaveCount(0);
    await expect(list.itemRow('Taco seasoning')).toHaveCount(0);

    // tbsp + ml merge into one litre-formatted row; grams promote to kg.
    await expect(list.itemRow('Olive oil').getByTestId('item-quantity')).toHaveText('1.2 l');
    await expect(list.itemRow('Milk').getByTestId('item-quantity')).toHaveText('1.2 kg');
    await expect(list.itemRow('Spaghetti').getByTestId('item-quantity')).toHaveText('200 g');
    await expect(list.itemRow('Butter').getByTestId('item-quantity')).toHaveText('50 g');
    await expect(list.itemRow('Lemon').getByTestId('item-quantity')).toHaveText('2 pcs');
    await expect(list.itemRow('Cucumber').getByTestId('item-quantity')).toHaveText('1 pcs');
    await expect(list.itemRow('Banana').getByTestId('item-quantity')).toHaveText('2 pcs');
    await expect(list.itemRow('Turmeric').getByTestId('item-quantity')).toHaveText('5 ml');
    // The Compound Meal component contributes its grams fallback (eatGrams * cookPortions).
    await expect(list.itemRow('Hummus dip').getByTestId('item-quantity')).toHaveText('400 g');

    // The isStaple ingredient is excluded from aggregation and only lives in the pantry.
    await expect(list.itemRow('Sea salt')).toHaveCount(0);
  });

  test('should expand contributing sources, fold in a matching manual item, and delete only the manual contribution', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    await seedAggregationScenario(page);
    const list = new ShoppingListPage(page);
    await list.goto();

    const oliveOil = list.itemRow('Olive oil');
    const sourcesToggle = oliveOil.getByTestId('item-sources-toggle');
    await sourcesToggle.click();

    // Two recipe sources with per-source formatted quantities; recipe sources are not deletable.
    const sources = oliveOil.getByTestId('item-sources');
    await expect(sources).toBeVisible();
    await expect(sources.getByTestId('source-quantity')).toHaveText(['2 tbsp', '1.2 l']);
    await expect(sources).toContainText('Pasta al Limone');
    await expect(sources).toContainText('Mediterranean Vinaigrette');
    await expect(sources.getByTestId('source-delete')).toHaveCount(0);

    // A manual item with a compatible name and unit visually merges into the auto row.
    await list.addManualItem({ name: 'Olive oil', quantity: '770', unit: 'ml', aisle: 'dry_goods' });
    await expect(list.toastWith('Added to your shopping list')).toBeVisible();
    await expect(oliveOil.getByTestId('item-quantity')).toHaveText('2 l');
    await expect(list.itemRows).toHaveCount(9);

    // The manual contribution deletes independently while the recipe item survives.
    await expect(sources.getByTestId('source-quantity')).toHaveText(['2 tbsp', '1.2 l', '770 ml']);
    const manualDelete = sources.getByTestId('source-delete');
    await expect(manualDelete).toHaveCount(1);
    await manualDelete.click();

    await expect(oliveOil.getByTestId('item-quantity')).toHaveText('1.2 l');
    await expect(sources.getByTestId('source-quantity')).toHaveText(['2 tbsp', '1.2 l']);
    await expect(sources.getByTestId('source-delete')).toHaveCount(0);
    await expect(oliveOil).toBeVisible();
  });
});
