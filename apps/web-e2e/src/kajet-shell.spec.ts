import { randomUUID } from 'node:crypto';

import { AuthPage } from './helpers/auth.page';
import { expect, test } from './helpers/e2e-fixtures';
import { ProfilePage } from './helpers/profile.page';
import { ShellPage } from './helpers/shell.page';

test.describe('Kajet Slice 1B - Auth, Responsive Shell, Simple/Macro Mode & Profile', () => {
  test('should redirect unauthenticated visits to sign-in, preserve deep links, and keep session across reloads', async ({
    page,
    seededMember,
  }) => {
    const auth = new AuthPage(page);
    const profile = new ProfilePage(page);

    await page.goto('/profile');

    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fprofile/);
    await expect(auth.heading).toHaveText('Sign in to Kajet');

    await auth.signIn(seededMember.email, 'WrongPassword!');
    await expect(auth.alert).toContainText('Invalid email or password');

    await auth.signIn(seededMember.email, seededMember.password);

    await expect(page).toHaveURL(/\/profile$/);
    await expect(profile.householdName).toContainText(seededMember.user.activeHousehold?.name ?? '');
    await expect(profile.householdRole).toContainText('Owner');

    await page.reload();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(profile.householdName).toContainText(seededMember.user.activeHousehold?.name ?? '');
  });

  test('should register in Simple Mode, toggle Macro Mode, persist preferences/language/theme across reload, and enforce >=48px touch targets', async ({
    page,
    trackEmail,
  }) => {
    const auth = new AuthPage(page);
    const shell = new ShellPage(page);
    const profile = new ProfilePage(page);
    const email = `e2e-register-${randomUUID().slice(0, 8)}@kajet.local`;
    trackEmail(email);

    await auth.gotoRegister();
    await auth.registerMember({
      displayName: 'Jan Kowalski',
      email,
      password: 'Password123!',
    });

    await expect(page).toHaveURL(/\/meal-plan$/);
    await expect(shell.sidebar).toBeVisible();
    await expect(shell.addRecipeCta).toContainText('Add Recipe');
    await expect(shell.desktopMacroSwitch).toHaveAttribute('aria-checked', 'false');

    const ctaBox = await shell.addRecipeCta.boundingBox();
    const macroSwitchBox = await shell.desktopMacroSwitch.boundingBox();
    expect(ctaBox?.height ?? 0).toBeGreaterThanOrEqual(48);
    expect(macroSwitchBox?.height ?? 0).toBeGreaterThanOrEqual(48);

    await shell.navigateDesktopTo('profile');
    await expect(page).toHaveURL(/\/profile$/);
    await expect(profile.avatar).toHaveText('JK');
    await expect(profile.macroGoalsCard).toBeHidden();

    await profile.macroModeSwitch.click();
    await expect(profile.macroGoalsCard).toBeVisible();
    await expect(shell.desktopMacroSwitch).toHaveAttribute('aria-checked', 'true');

    await profile.displayNameInput.fill('Maria Nowak');
    await expect(profile.avatar).toHaveText('MN');
    await profile.languageSelect.selectOption('pl');
    await profile.unitSystemSelect.selectOption('imperial');
    await profile.kcalGoalInput.fill('2150');
    await profile.darkThemeButton.click();

    await expect.poll(() => profile.getAppliedTheme()).toBe('dark');
    await profile.saveButton.click();

    await expect(profile.pageTitle).toHaveText('Profil i ustawienia');

    await page.reload();

    await expect.poll(() => profile.getAppliedTheme()).toBe('dark');
    await expect(profile.pageTitle).toHaveText('Profil i ustawienia');
    await expect(profile.macroGoalsCard).toBeVisible();
    await expect(profile.kcalGoalInput).toHaveValue('2150');
    await expect(profile.displayNameInput).toHaveValue('Maria Nowak');
    await expect(profile.avatar).toHaveText('MN');

    const darkSaveBox = await profile.saveButton.boundingBox();
    const darkInputBox = await profile.displayNameInput.boundingBox();
    expect(darkSaveBox?.height ?? 0).toBeGreaterThanOrEqual(48);
    expect(darkInputBox?.height ?? 0).toBeGreaterThanOrEqual(48);

    await profile.logoutButton.click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('should render mobile sticky top bar and 5-slot bottom navigation with >=48px targets and explicit labels', async ({
    page,
    signedInMember,
  }) => {
    void signedInMember;
    await page.setViewportSize({ width: 390, height: 844 });

    const shell = new ShellPage(page);
    await page.goto('/meal-plan');

    await expect(shell.sidebar).toBeHidden();
    await expect(shell.mobileTopbar).toBeVisible();
    await expect(shell.mobileLogo).toHaveAttribute('width', '36');
    await expect(shell.mobileLogo).toHaveAttribute('height', '36');
    await expect(shell.mobileBrandLink).toContainText('Kajet');
    await expect(shell.mobileBrandLink).not.toContainText('Kitchen notebook & planner');
    await expect(shell.mobileBottomNav).toBeVisible();
    await expect(shell.mobileBottomNavLinks).toHaveCount(5);
    await expect(shell.mobileBottomNav).toContainText('Plan');
    await expect(shell.mobileBottomNav).toContainText('Recipes');
    await expect(shell.mobileBottomNav).toContainText('Add');
    await expect(shell.mobileBottomNav).not.toContainText('+ Add');
    await expect(shell.mobileBottomNav).toContainText('Shopping');
    await expect(shell.mobileBottomNav).toContainText('Profile');

    const mobileAddBox = await shell.mobileAddRecipeNav.boundingBox();
    expect(mobileAddBox?.height ?? 0).toBeGreaterThanOrEqual(48);

    await shell.navigateMobileTo('recipes');
    await expect(page).toHaveURL(/\/recipes$/);
    await expect(shell.mainHeading).toHaveText('Recipes');

    await shell.navigateMobileTo('add-recipe');
    await expect(page).toHaveURL(/\/recipes$/);
    await expect(shell.addRecipeDialog).toBeVisible();
    await shell.dialogCloseButton.click();
    await expect(shell.addRecipeDialog).toHaveCount(0);

    await shell.navigateMobileTo('shopping-list');
    await expect(page).toHaveURL(/\/shopping-list$/);
    await expect(shell.mainHeading).toHaveText('Shopping List');

    await shell.navigateMobileTo('profile');
    await expect(page).toHaveURL(/\/profile$/);
    await expect(shell.mainHeading).toHaveText('Profile & Preferences');

    await shell.navigateMobileTo('meal-plan');
    await expect(page).toHaveURL(/\/meal-plan$/);
    await expect(shell.mainHeading).toHaveText('Meal Plan');

    await shell.mobileMacroSwitch.click();
    await expect(shell.mobileMacroSwitch).toHaveAttribute('aria-checked', 'true');

    await page.reload();
    await expect(shell.mobileMacroSwitch).toHaveAttribute('aria-checked', 'true');
  });
});
