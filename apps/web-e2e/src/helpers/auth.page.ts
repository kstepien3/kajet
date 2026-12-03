import type { Locator, Page } from '@playwright/test';

export class AuthPage {
  readonly heading: Locator;
  readonly logo: Locator;
  readonly displayNameInput: Locator;
  readonly initialsInput: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  readonly createAccountLink: Locator;
  readonly signInLink: Locator;
  readonly alert: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.heading = this.#page.getByRole('heading', { level: 1 });
    this.logo = this.#page.getByTestId('kajet-notebook-leaf-logo');
    this.displayNameInput = this.#page.getByLabel('Display name');
    this.initialsInput = this.#page.getByLabel('Initials');
    this.emailInput = this.#page.getByLabel('Email');
    this.passwordInput = this.#page.getByLabel('Password');
    this.submitButton = this.#page.getByRole('button', { name: /Sign in|Create account/i });
    this.createAccountLink = this.#page.getByRole('link', { name: 'Create account' });
    this.signInLink = this.#page.getByRole('link', { name: 'Sign in' });
    this.alert = this.#page.getByRole('alert');
  }

  async gotoLogin(): Promise<void> {
    await this.#page.goto('/login');
  }

  async gotoRegister(): Promise<void> {
    await this.#page.goto('/register');
  }

  async registerMember(data: {
    displayName: string;
    initials?: string;
    email: string;
    password: string;
  }): Promise<void> {
    await this.displayNameInput.fill(data.displayName);
    if (data.initials) {
      await this.initialsInput.fill(data.initials);
    }
    await this.emailInput.fill(data.email);
    await this.passwordInput.fill(data.password);
    await this.submitButton.click();
  }

  async signIn(email: string, password: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }
}
