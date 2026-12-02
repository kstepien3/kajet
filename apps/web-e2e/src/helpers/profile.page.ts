import type { Locator, Page } from '@playwright/test';

export class ProfilePage {
  readonly pageTitle: Locator;
  readonly displayNameInput: Locator;
  readonly initialsInput: Locator;
  readonly languageSelect: Locator;
  readonly unitSystemSelect: Locator;
  readonly macroModeSwitch: Locator;
  readonly macroGoalsCard: Locator;
  readonly kcalGoalInput: Locator;
  readonly saveButton: Locator;
  readonly householdName: Locator;
  readonly householdRole: Locator;
  readonly darkThemeButton: Locator;
  readonly logoutButton: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.pageTitle = this.#page.getByRole('heading', { level: 1 });
    this.displayNameInput = this.#page.getByLabel(/Display name|Nazwa wyświetlana/);
    this.initialsInput = this.#page.getByLabel(/Initials|Inicjały/);
    this.languageSelect = this.#page.getByLabel(/Language|Język/);
    this.unitSystemSelect = this.#page.getByLabel(/Unit system|System jednostek/);
    this.macroModeSwitch = this.#page.getByTestId('profile-macro-mode-switch').getByRole('switch');
    this.macroGoalsCard = this.#page.getByTestId('profile-macro-goals-card');
    this.kcalGoalInput = this.#page.getByLabel(/Daily calorie goal|Dzienny cel kalorii/);
    this.saveButton = this.#page.getByTestId('profile-save-button');
    this.householdName = this.#page.getByTestId('profile-household-name');
    this.householdRole = this.#page.getByTestId('profile-household-role');
    this.darkThemeButton = this.#page.getByRole('radio', { name: /Dark|Ciemny/ });
    this.logoutButton = this.#page.getByTestId('profile-logout-button');
  }

  async getAppliedTheme(): Promise<string | null> {
    return this.#page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  }
}
