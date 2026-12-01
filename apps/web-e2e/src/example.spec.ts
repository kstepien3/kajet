import { expect, test } from '@playwright/test';

test('should render Kajet heading on home page', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Kajet' })).toBeVisible();
});
