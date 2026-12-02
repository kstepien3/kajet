import type { Locator, Page } from '@playwright/test';

export class ShellPage {
  readonly sidebar: Locator;
  readonly mobileTopbar: Locator;
  readonly mobileBottomNav: Locator;
  readonly mobileBottomNavLinks: Locator;
  readonly mobileAddRecipeNav: Locator;
  readonly mobileRecipesNav: Locator;
  readonly addRecipeCta: Locator;
  readonly desktopMacroSwitch: Locator;
  readonly mobileMacroSwitch: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.sidebar = this.#page.getByTestId('app-shell-sidebar');
    this.mobileTopbar = this.#page.getByTestId('app-shell-mobile-topbar');
    this.mobileBottomNav = this.#page.getByTestId('app-shell-mobile-bottom-nav');
    this.mobileBottomNavLinks = this.mobileBottomNav.getByRole('link');
    this.mobileAddRecipeNav = this.#page.getByTestId('mobile-nav-add-recipe');
    this.mobileRecipesNav = this.#page.getByTestId('mobile-nav-recipes');
    this.addRecipeCta = this.#page.getByTestId('app-shell-add-recipe');
    this.desktopMacroSwitch = this.#page.getByTestId('desktop-macro-mode-toggle').getByRole('switch');
    this.mobileMacroSwitch = this.#page.getByTestId('mobile-macro-mode-toggle').getByRole('switch');
  }

  async navigateDesktopTo(key: 'meal-plan' | 'recipes' | 'shopping-list' | 'profile'): Promise<void> {
    await this.#page.getByTestId(`desktop-nav-${key}`).click();
  }
}
