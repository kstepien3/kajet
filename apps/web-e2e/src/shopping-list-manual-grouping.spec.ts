import { expect, test } from './helpers/e2e-fixtures';
import { todayLocalString } from './helpers/meal-plan-dates';
import { ShoppingListPage } from './helpers/shopping-list.page';

test.describe('Shopping List manual item grouping', () => {
  test('should render identical manual adds as one expandable row with per-source delete', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const shopping = new ShoppingListPage(page);
    const anchorDate = todayLocalString();

    for (const quantity of [1, 2]) {
      await shopping.seedManualItem({ anchorDate, name: 'Test', quantity, unit: 'pcs', aisle: 'other' });
    }

    await shopping.goto();
    const row = shopping.itemRowLocators('Test');
    await expect(row.rows).toHaveCount(1);
    await expect(shopping.shareButton).toBeVisible();

    await expect(row.sourcesToggle).toBeVisible();
    await row.sourcesToggle.click();
    await expect(row.sourceEdits).toHaveCount(2);
    await expect(row.sourceDeletes).toHaveCount(2);

    await row.sourceDeletes.first().click();
    await expect(row.sourcesToggle).toHaveCount(0);
    await expect(row.rowToggle).toBeVisible();
  });
});
