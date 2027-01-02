import type { Locator, Page } from '@playwright/test';

import type { CreateManualShoppingItemInput, SupermarketAisle } from '@kajet/shared-contracts';

/** Locator bundle for one Shopping List row, addressed by its name text. */
export interface ShoppingItemRowLocators {
  readonly rows: Locator;
  readonly name: Locator;
  readonly quantity: Locator;
  readonly check: Locator;
  readonly edit: Locator;
  readonly delete: Locator;
  readonly sourcesToggle: Locator;
  readonly sources: Locator;
  readonly rowToggle: Locator;
  readonly sourceQuantities: Locator;
  readonly sourceEdits: Locator;
  readonly sourceDeletes: Locator;
}

/** Locator bundle for one Pantry Staple row, addressed by its name text. */
export interface PantryStapleRowLocators {
  readonly row: Locator;
  readonly aisle: Locator;
  readonly quantity: Locator;
  readonly lastBought: Locator;
  readonly lowStock: Locator;
  readonly onList: Locator;
  readonly addToList: Locator;
  readonly edit: Locator;
  readonly delete: Locator;
}

/**
 * Shopping List page object: the rolling-window header and summary, week navigator and multi-day
 * strip, aisle-grouped item cards, the docked manual-item quick bar, the collapsed Pantry Staples
 * accordion with its form/delete dialogs, and the Share export dialog.
 */
export class ShoppingListPage {
  readonly title: Locator;
  readonly summary: Locator;
  readonly toBuyCount: Locator;
  readonly daysSelectedChip: Locator;
  readonly shareButton: Locator;
  readonly weekPrevious: Locator;
  readonly weekNext: Locator;
  readonly dayCells: Locator;
  readonly itemRows: Locator;
  readonly shoppingBadge: Locator;
  readonly pantryToggle: Locator;
  readonly pantryBody: Locator;
  readonly pantryAddStaple: Locator;
  readonly pantryStapleRows: Locator;
  readonly stapleForm: Locator;
  readonly stapleNameInput: Locator;
  readonly stapleAisleSelect: Locator;
  readonly stapleQuantityInput: Locator;
  readonly stapleUnitSelect: Locator;
  readonly stapleSaveButton: Locator;
  readonly deleteConfirmButton: Locator;
  readonly shareDialog: Locator;
  readonly sharePreview: Locator;
  readonly includeCheckedSwitch: Locator;
  readonly copyButton: Locator;
  readonly sendButton: Locator;
  readonly quickNameInput: Locator;
  readonly quickQuantityInput: Locator;
  readonly quickUnitSelect: Locator;
  readonly quickAisleSelect: Locator;
  readonly quickSubmitButton: Locator;
  readonly quickCancelButton: Locator;
  readonly dialog: Locator;
  readonly navMealPlan: Locator;
  readonly toasts: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.title = page.getByTestId('shopping-list-title');
    this.summary = page.getByTestId('shopping-list-summary');
    this.toBuyCount = page.getByTestId('shopping-list-to-buy-count');
    this.daysSelectedChip = page.getByTestId('days-selected-chip');
    this.shareButton = page.getByTestId('shopping-list-share');
    this.weekPrevious = page.getByTestId('week-previous');
    this.weekNext = page.getByTestId('week-next');
    this.dayCells = page.getByTestId('day-strip-day');
    this.itemRows = page.getByTestId('shopping-item-row');
    this.shoppingBadge = page.getByTestId('desktop-nav-shopping-list').getByTestId('nav-badge');
    this.pantryToggle = page.getByTestId('pantry-toggle');
    this.pantryBody = page.getByTestId('pantry-body');
    this.pantryAddStaple = page.getByTestId('pantry-add-staple');
    this.pantryStapleRows = page.getByTestId('pantry-staple-row');
    // Form fields scope under the form testid: the accordion rows reuse the same field testids.
    this.stapleForm = page.getByTestId('pantry-staple-form');
    this.stapleNameInput = this.stapleForm.getByTestId('pantry-staple-name').getByRole('textbox');
    this.stapleAisleSelect = this.stapleForm.getByTestId('pantry-staple-aisle').getByRole('combobox');
    this.stapleQuantityInput = this.stapleForm.getByTestId('pantry-staple-quantity').getByRole('spinbutton');
    this.stapleUnitSelect = this.stapleForm.getByTestId('pantry-staple-unit').getByRole('combobox');
    this.stapleSaveButton = page.getByTestId('pantry-staple-save');
    this.deleteConfirmButton = page.getByTestId('pantry-delete-confirm');
    this.shareDialog = page.getByTestId('share-shopping-list-dialog');
    this.sharePreview = page.getByTestId('share-preview');
    this.includeCheckedSwitch = page.getByTestId('share-include-checked').getByRole('switch');
    this.copyButton = page.getByTestId('share-copy');
    this.sendButton = page.getByTestId('share-send');
    this.quickNameInput = page.getByTestId('manual-item-name').getByRole('textbox');
    this.quickQuantityInput = page.getByTestId('manual-item-quantity').getByRole('spinbutton');
    this.quickUnitSelect = page.getByTestId('manual-item-unit').getByRole('combobox');
    this.quickAisleSelect = page.getByTestId('manual-item-aisle').getByRole('combobox');
    this.quickSubmitButton = page.getByTestId('manual-item-submit');
    this.quickCancelButton = page.getByTestId('manual-item-cancel');
    this.dialog = page.getByRole('dialog');
    this.navMealPlan = page.getByTestId('desktop-nav-meal-plan');
    this.toasts = page.getByTestId('zen-toast-item');
  }

  async goto(): Promise<void> {
    await this.#page.goto('/shopping-list');
  }

  aisleCard(aisle: SupermarketAisle): Locator {
    return this.#page.getByTestId(`aisle-group-${aisle}`);
  }

  aisleRows(aisle: SupermarketAisle): Locator {
    return this.aisleCard(aisle).getByTestId('aisle-rows');
  }

  aisleItemRows(aisle: SupermarketAisle): Locator {
    return this.aisleRows(aisle).getByTestId('shopping-item-row');
  }

  /** The item row whose name contains `name` (row testids are per-instance). */
  itemRow(name: string): Locator {
    return this.itemRows.filter({ hasText: name });
  }

  /** The item row's named locators for row and grouped-source assertions. */
  itemRowLocators(name: string): ShoppingItemRowLocators {
    const rows = this.itemRow(name);
    const sources = rows.getByTestId('item-sources');
    return {
      rows,
      name: rows.getByTestId('item-name'),
      quantity: rows.getByTestId('item-quantity'),
      check: rows.getByTestId('item-check'),
      edit: rows.getByTestId('item-edit'),
      delete: rows.getByTestId('item-delete'),
      sourcesToggle: rows.getByTestId('item-sources-toggle'),
      sources,
      rowToggle: rows.getByTestId('item-row-toggle'),
      sourceQuantities: sources.getByTestId('source-quantity'),
      sourceEdits: sources.getByTestId('source-edit'),
      sourceDeletes: sources.getByTestId('source-delete'),
    };
  }

  /** Seeds a manual Shopping List item through the API so several identical adds group into one row. */
  async seedManualItem(params: CreateManualShoppingItemInput): Promise<void> {
    const response = await this.#page.request.post('/api/shopping-list/items', { data: params });
    if (!response.ok()) {
      throw new Error(`Failed to seed manual Shopping List item (${response.status()}): ${await response.text()}`);
    }
  }

  /**
   * A day-strip cell for `date`. `data-date` is a stable per-cell data attribute, so this scopes
   * the shared day-strip testid to one day without relying on window position.
   */
  dayCell(date: string): Locator {
    return this.#page.locator(`[data-testid="day-strip-day"][data-date="${date}"]`);
  }

  /** The Pantry Staple row for `name`, matched through its name cell. */
  stapleRow(name: string): Locator {
    return this.pantryStapleRows.filter({
      has: this.#page.getByTestId('pantry-staple-name').filter({ hasText: name }),
    });
  }

  /** Named locators for one Pantry Staple row's metadata, state badges, and actions. */
  stapleRowLocators(name: string): PantryStapleRowLocators {
    const row = this.stapleRow(name);
    return {
      row,
      aisle: row.getByTestId('pantry-staple-aisle'),
      quantity: row.getByTestId('pantry-staple-quantity'),
      lastBought: row.getByTestId('pantry-last-bought'),
      lowStock: row.getByTestId('pantry-low-stock'),
      onList: row.getByTestId('pantry-on-list'),
      addToList: row.getByTestId('pantry-add-to-list'),
      edit: row.getByTestId('pantry-edit-staple'),
      delete: row.getByTestId('pantry-delete-staple'),
    };
  }

  /** Fills the docked quick bar with a manual item and submits it. */
  async addManualItem(values: { name: string; quantity?: string; unit?: string; aisle?: string }): Promise<void> {
    const { name, quantity, unit, aisle } = values;
    await this.quickNameInput.fill(name);
    if (quantity !== undefined) await this.quickQuantityInput.fill(quantity);
    if (unit !== undefined) await this.quickUnitSelect.selectOption(unit);
    if (aisle !== undefined) await this.quickAisleSelect.selectOption(aisle);
    await this.quickSubmitButton.click();
  }

  toastWith(text: string | RegExp): Locator {
    return this.toasts.filter({ hasText: text });
  }
}
