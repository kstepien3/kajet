import type { Locator, Page } from '@playwright/test';

export class ShellPage {
  readonly sidebar: Locator;
  readonly desktopBrandLink: Locator;
  readonly desktopLogo: Locator;
  readonly desktopLogoutButton: Locator;
  readonly mobileTopbar: Locator;
  readonly mobileBrandLink: Locator;
  readonly mobileLogo: Locator;
  readonly mobileBottomNav: Locator;
  readonly mobileBottomNavLinks: Locator;
  readonly mobileAddRecipeNav: Locator;
  readonly addRecipeCta: Locator;
  readonly addRecipeDialog: Locator;
  readonly addRecipeDialogTabs: Locator;
  readonly addRecipeDialogPlaceholder: Locator;
  readonly dialogCloseButton: Locator;
  readonly breadcrumbsNav: Locator;
  readonly desktopMacroSwitch: Locator;
  readonly mobileMacroSwitch: Locator;
  readonly mainHeading: Locator;
  readonly dockSlot: Locator;
  readonly dockedCookingBanner: Locator;
  readonly cookingBanner: Locator;
  readonly cookingBannerLink: Locator;
  readonly cookingBannerTitle: Locator;
  readonly cookingBannerStep: Locator;
  readonly cookingBannerTimer: Locator;
  readonly cookingBannerDismiss: Locator;
  readonly cookingBannerDivider: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.sidebar = this.#page.getByTestId('app-shell-sidebar');
    this.desktopBrandLink = this.sidebar.getByRole('link', { name: /Kajet/ });
    this.desktopLogo = this.sidebar.getByTestId('kajet-notebook-leaf-logo');
    this.desktopLogoutButton = this.#page.getByTestId('desktop-logout-button');
    this.mobileTopbar = this.#page.getByTestId('app-shell-mobile-topbar');
    this.mobileBrandLink = this.mobileTopbar.getByRole('link', { name: /Kajet/ });
    this.mobileLogo = this.mobileTopbar.getByTestId('kajet-notebook-leaf-logo');
    this.mobileBottomNav = this.#page.getByTestId('app-shell-mobile-bottom-nav');
    this.mobileBottomNavLinks = this.mobileBottomNav.getByTestId(/^mobile-nav-/);
    this.mobileAddRecipeNav = this.#page.getByTestId('mobile-nav-add-recipe');
    this.addRecipeCta = this.#page.getByTestId('app-shell-add-recipe');
    this.addRecipeDialog = this.#page.getByTestId('add-recipe-dialog');
    this.addRecipeDialogTabs = this.addRecipeDialog.getByRole('tab');
    this.addRecipeDialogPlaceholder = this.#page.getByTestId('add-recipe-dialog-placeholder');
    this.dialogCloseButton = this.#page.getByRole('button', { name: /Close|Zamknij/ });
    this.breadcrumbsNav = this.#page.getByRole('navigation', { name: 'Breadcrumb' });
    this.desktopMacroSwitch = this.#page.getByTestId('desktop-macro-mode-toggle').getByRole('switch');
    this.mobileMacroSwitch = this.#page.getByTestId('mobile-macro-mode-toggle').getByRole('switch');
    this.mainHeading = this.#page.getByRole('heading', { level: 1 });
    this.dockSlot = this.#page.getByTestId('app-shell-dock-slot');
    this.dockedCookingBanner = this.dockSlot.getByTestId('cooking-banner');
    this.cookingBanner = this.#page.getByTestId('cooking-banner');
    this.cookingBannerLink = this.#page.getByTestId('cooking-banner-link');
    this.cookingBannerTitle = this.#page.getByTestId('cooking-banner-title');
    this.cookingBannerStep = this.#page.getByTestId('cooking-banner-step');
    this.cookingBannerTimer = this.#page.getByTestId('cooking-banner-timer');
    this.cookingBannerDismiss = this.#page.getByTestId('cooking-banner-dismiss');
    this.cookingBannerDivider = this.#page.getByTestId('cooking-banner-divider');
  }

  async navigateDesktopTo(key: 'meal-plan' | 'recipes' | 'shopping-list' | 'profile'): Promise<void> {
    await this.#page.getByTestId(`desktop-nav-${key}`).click();
  }

  navigateMobileTo(key: 'meal-plan' | 'recipes' | 'add-recipe' | 'shopping-list' | 'profile'): Promise<void> {
    return this.#page.getByTestId(`mobile-nav-${key}`).click();
  }

  addRecipeTab(tab: 'link' | 'pdf' | 'photo' | 'manual'): Locator {
    return this.addRecipeDialog.getByTestId(`add-recipe-tab-${tab}`);
  }
}
