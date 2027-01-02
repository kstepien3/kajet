import type { Locator, Page } from '@playwright/test';

/** Locator bundle for one Shopping List row, addressed by its name text. */
export interface ShoppingItemRowLocators {
  readonly rows: Locator;
  readonly sourcesToggle: Locator;
  readonly rowToggle: Locator;
  readonly sourceDeletes: Locator;
}

/** The rolling Shopping List page: row locators and manual-item seeding at the API layer. */
export class ShoppingListPage {
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
  }

  async goto(): Promise<void> {
    await this.#page.goto('/shopping-list');
  }

  itemRow(name: string): ShoppingItemRowLocators {
    const rows = this.#page.getByTestId('shopping-item-row').filter({ hasText: name });
    return {
      rows,
      sourcesToggle: rows.getByTestId('item-sources-toggle'),
      rowToggle: rows.getByTestId('item-row-toggle'),
      sourceDeletes: rows.getByTestId('source-delete'),
    };
  }

  async addManualItem(params: { anchorDate: string; name: string; quantity: number; unit: string; aisle: string }) {
    const response = await this.#page.request.post('/api/shopping-list/items', { data: params });
    if (!response.ok()) {
      throw new Error(`Failed to seed manual Shopping List item (${response.status()}): ${await response.text()}`);
    }
    return response.json();
  }
}
