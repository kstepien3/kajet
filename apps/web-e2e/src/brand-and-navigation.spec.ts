import { AuthPage } from './helpers/auth.page';
import { expect, test } from './helpers/e2e-fixtures';
import { ProfilePage } from './helpers/profile.page';
import { ShellPage } from './helpers/shell.page';

test.describe('Kajet Brand Lockup, Static Assets & Route Guards', () => {
  test('should render Kajet logo on auth views, preserve returnUrl across auth links, and serve updated favicon and PWA assets', async ({
    page,
  }) => {
    const auth = new AuthPage(page);

    await page.goto('/recipes');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Frecipes/);
    await expect(auth.logo).toHaveAttribute('viewBox', '0 0 44 44');
    await expect(auth.logo).toHaveAttribute('width', '40');
    await expect(auth.logo).toHaveAttribute('height', '40');

    await auth.createAccountLink.click();
    await expect(page).toHaveURL(/\/register\?returnUrl=%2Frecipes/);
    await expect(auth.heading).toHaveText('Create your Kajet account');
    await expect(auth.logo).toHaveAttribute('viewBox', '0 0 44 44');
    await expect(auth.logo).toHaveAttribute('width', '40');

    await auth.signInLink.click();
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Frecipes/);

    const faviconSvgRes = await page.request.get('/favicon.svg');
    expect(faviconSvgRes.status()).toBe(200);
    expect(await faviconSvgRes.text()).toContain('viewBox="0 0 44 44"');

    const faviconIcoRes = await page.request.get('/favicon.ico');
    expect(faviconIcoRes.status()).toBe(200);

    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      icons: { src: string; purpose?: string }[];
    };
    expect(manifest.icons.some(icon => icon.src === 'icons/icon-192x192.png' && icon.purpose === 'any')).toBe(true);
    expect(
      manifest.icons.some(icon => icon.src === 'icons/icon-512x512-maskable.png' && icon.purpose === 'maskable')
    ).toBe(true);

    const icon192Res = await page.request.get('/icons/icon-192x192.png');
    expect(icon192Res.status()).toBe(200);

    const iconMaskableRes = await page.request.get('/icons/icon-512x512-maskable.png');
    expect(iconMaskableRes.status()).toBe(200);
  });

  test('should render desktop logo lockup with localized tagline, guard guest routes, traverse all desktop views, and sign out from sidebar', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    const auth = new AuthPage(page);
    const shell = new ShellPage(page);
    const profile = new ProfilePage(page);

    await auth.gotoLogin();
    await expect(page).toHaveURL(/\/meal-plan$/);

    await auth.gotoRegister();
    await expect(page).toHaveURL(/\/meal-plan$/);

    await page.goto('/does-not-exist');
    await expect(page).toHaveURL(/\/meal-plan$/);

    await expect(shell.desktopLogo).toHaveAttribute('viewBox', '0 0 44 44');
    await expect(shell.desktopLogo).toHaveAttribute('width', '44');
    await expect(shell.desktopLogo).toHaveAttribute('height', '44');
    await expect(shell.desktopBrandLink).toContainText('Kajet');
    await expect(shell.desktopBrandLink).toContainText('Kitchen notebook & planner');
    await expect(shell.desktopBrandLink).not.toContainText('Simple Mode');
    await expect(shell.desktopBrandLink).not.toContainText('Macro Mode');

    await shell.navigateDesktopTo('recipes');
    await expect(page).toHaveURL(/\/recipes$/);
    await expect(shell.mainHeading).toHaveText('Your Recipe Notebook');
    await expect(shell.breadcrumbsNav).toHaveCount(0);

    await shell.addRecipeCta.click();
    await expect(page).toHaveURL(/\/recipes$/);
    await expect(shell.addRecipeDialog).toBeVisible();
    await expect(shell.addRecipeDialogTabs).toHaveCount(4);
    await expect(shell.addRecipeTab('link')).toBeDisabled();
    await expect(shell.addRecipeTab('pdf')).toBeDisabled();
    await expect(shell.addRecipeTab('photo')).toBeDisabled();
    await expect(shell.addRecipeTab('manual')).toBeEnabled();
    await expect(shell.addRecipeDialogPlaceholder).toBeVisible();
    await shell.dialogCloseButton.click();
    await expect(shell.addRecipeDialog).toHaveCount(0);

    await shell.navigateDesktopTo('shopping-list');
    await expect(page).toHaveURL(/\/shopping-list$/);
    await expect(shell.mainHeading).toHaveText('Shopping List');
    await expect(shell.breadcrumbsNav).toHaveCount(0);

    await shell.navigateDesktopTo('profile');
    await expect(page).toHaveURL(/\/profile$/);
    await expect(shell.mainHeading).toHaveText('Profile & Preferences');
    await expect(shell.breadcrumbsNav).toHaveCount(0);

    await profile.languageSelect.selectOption('pl');
    await profile.saveButton.click();
    await expect(shell.desktopBrandLink).toContainText('Zeszyt i planer kuchni');

    await shell.navigateDesktopTo('meal-plan');
    await expect(page).toHaveURL(/\/meal-plan$/);
    await expect(shell.mainHeading).toHaveText('Plan posiłków');

    await shell.desktopLogoutButton.click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
