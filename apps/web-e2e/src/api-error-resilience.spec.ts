import { AuthPage } from './helpers/auth.page';
import { expect, test } from './helpers/e2e-fixtures';

test.describe('API Error Resilience (Stubbed Edge Cases)', () => {
  test('should display an accessible alert when sign-in receives a 500 server error', async ({ page }) => {
    await page.route('**/api/auth/login', async route => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ statusCode: 500, message: 'Service temporarily unavailable' }),
      });
    });

    const auth = new AuthPage(page);
    await auth.gotoLogin();
    await auth.signIn('tytus@kajet.local', 'Password123!');

    await expect(auth.alert).toBeVisible();
    await expect(auth.alert).toContainText('Service temporarily unavailable');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('should display friendly service-unavailable alert when proxy returns 502 Bad Gateway', async ({ page }) => {
    await page.route('**/api/auth/login', async route => {
      await route.fulfill({
        status: 502,
        contentType: 'text/plain',
        body: 'Bad Gateway',
      });
    });

    const auth = new AuthPage(page);
    await auth.gotoLogin();
    await auth.signIn('tytus@kajet.local', 'Password123!');

    await expect(auth.alert).toBeVisible();
    await expect(auth.alert).toContainText('Unable to reach the Kajet server');
    await expect(auth.alert).not.toContainText('http://');
    await expect(page).toHaveURL(/\/login$/);
  });
});
