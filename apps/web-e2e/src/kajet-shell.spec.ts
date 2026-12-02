import { expect, test } from '@playwright/test';

import { installKajetApiMock } from './helpers/api-mock';
import { AuthPage } from './helpers/auth.page';
import { ProfilePage } from './helpers/profile.page';
import { ShellPage } from './helpers/shell.page';

test.describe('Kajet Slice 1B - Auth, Responsive Shell, Simple/Macro Mode & Profile', () => {
  test('should redirect unauthenticated visits to sign-in, preserve deep links, and keep session across reloads', async ({
    page,
  }) => {
    await installKajetApiMock(page, null);
    const auth = new AuthPage(page);
    const profile = new ProfilePage(page);

    await page.goto('/profile');

    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fprofile/);
    await expect(auth.heading).toHaveText('Sign in to Kajet');

    await auth.signIn('anna@kajet.local', 'WrongPassword!');
    await expect(auth.alert).toContainText('Invalid email or password');

    await auth.signIn('anna@kajet.local', 'Password123!');

    await expect(page).toHaveURL(/\/profile$/);
    await expect(profile.householdName).toContainText("Anna Kowalska's Kitchen");
    await expect(profile.householdRole).toContainText('Owner');

    await page.reload();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(profile.householdName).toContainText("Anna Kowalska's Kitchen");
  });

  test('should register in Simple Mode, toggle Macro Mode, persist preferences/language/theme across reload, and enforce >=48px touch targets', async ({
    page,
  }) => {
    await installKajetApiMock(page, null);
    const auth = new AuthPage(page);
    const shell = new ShellPage(page);
    const profile = new ProfilePage(page);

    await auth.gotoRegister();
    await auth.registerMember({
      displayName: 'Jan Kowalski',
      initials: 'JK',
      email: 'jan@kajet.local',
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
    await expect(profile.macroGoalsCard).toBeHidden();

    await profile.macroModeSwitch.click();
    await expect(profile.macroGoalsCard).toBeVisible();
    await expect(shell.desktopMacroSwitch).toHaveAttribute('aria-checked', 'true');

    await profile.displayNameInput.fill('Janusz Kowalski');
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
    await expect(profile.displayNameInput).toHaveValue('Janusz Kowalski');

    const darkSaveBox = await profile.saveButton.boundingBox();
    const darkInputBox = await profile.displayNameInput.boundingBox();
    expect(darkSaveBox?.height ?? 0).toBeGreaterThanOrEqual(48);
    expect(darkInputBox?.height ?? 0).toBeGreaterThanOrEqual(48);

    await profile.logoutButton.click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('should render mobile sticky top bar and 5-slot bottom navigation with >=48px targets and explicit labels', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installKajetApiMock(page, {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'anna@kajet.local',
      displayName: 'Anna Kowalska',
      initials: 'AK',
      language: 'en',
      unitSystem: 'metric',
      appMode: 'simple',
      activeHouseholdId: '22222222-2222-4222-8222-222222222222',
      activeHousehold: {
        id: '22222222-2222-4222-8222-222222222222',
        name: "Anna Kowalska's Kitchen",
        role: 'owner',
      },
      dailyKcalGoal: null,
      dailyProteinGoal: null,
      dailyCarbsGoal: null,
      dailyFatGoal: null,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    });

    const shell = new ShellPage(page);
    await page.goto('/meal-plan');

    await expect(shell.sidebar).toBeHidden();
    await expect(shell.mobileTopbar).toBeVisible();
    await expect(shell.mobileBottomNav).toBeVisible();
    await expect(shell.mobileBottomNavLinks).toHaveCount(5);
    await expect(shell.mobileBottomNav).toContainText('Plan');
    await expect(shell.mobileBottomNav).toContainText('Recipes');
    await expect(shell.mobileBottomNav).toContainText('+ Add');
    await expect(shell.mobileBottomNav).toContainText('Shopping');
    await expect(shell.mobileBottomNav).toContainText('Profile');

    const mobileAddBox = await shell.mobileAddRecipeNav.boundingBox();
    expect(mobileAddBox?.height ?? 0).toBeGreaterThanOrEqual(48);

    await shell.mobileRecipesNav.click();
    await expect(page).toHaveURL(/\/recipes$/);

    await shell.mobileMacroSwitch.click();
    await expect(shell.mobileMacroSwitch).toHaveAttribute('aria-checked', 'true');
  });
});
