import { type CreateRecipeInput, type RecipeResponse, RecipeResponseSchema } from '@kajet/shared-contracts';
import type { Locator, Page } from '@playwright/test';

export class RecipesPage {
  readonly searchInput: Locator;
  readonly addRecipeButton: Locator;
  readonly cards: Locator;
  readonly emptyFiltered: Locator;
  readonly clearFiltersButton: Locator;
  readonly backButton: Locator;
  readonly pdfButton: Locator;
  readonly editButton: Locator;
  readonly deleteButton: Locator;
  readonly deleteConfirmButton: Locator;
  readonly scaleDecreaseButton: Locator;
  readonly scaleIncreaseButton: Locator;
  readonly yieldDisplay: Locator;
  readonly unitSelect: Locator;
  readonly macroPill: Locator;
  readonly attributionImported: Locator;
  readonly attributionOriginal: Locator;
  readonly sourceUrlLink: Locator;
  readonly sourceAuthorLink: Locator;
  readonly equipmentSection: Locator;
  readonly familyNote: Locator;
  readonly pantryBadge: Locator;
  readonly stepItems: Locator;
  readonly mealSlotBadges: Locator;
  readonly startCookingButton: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.searchInput = this.#page.getByPlaceholder(/Search by title|Szukaj po nazwie/);
    this.addRecipeButton = this.#page.getByTestId('recipes-add-recipe-button');
    this.cards = this.#page.getByTestId('recipe-card');
    this.emptyFiltered = this.#page.getByTestId('recipes-empty-filtered');
    this.clearFiltersButton = this.#page.getByRole('button', { name: /Clear filters|Wyczyść filtry/ });
    this.backButton = this.#page.getByRole('link', { name: /Back to Cookbook|Wszystkie przepisy/ });
    this.pdfButton = this.#page.getByRole('button', { name: /Export PDF|Pobierz PDF/ });
    this.editButton = this.#page.getByRole('button', { name: /^Edit$|^Edytuj$/ });
    this.deleteButton = this.#page.getByRole('button', { name: /^Delete$|^Usuń$/ });
    this.deleteConfirmButton = this.#page.getByTestId('delete-recipe-confirm-button');
    this.scaleDecreaseButton = this.#page.getByRole('button', { name: /Decrease portions|Zmniejsz porcje/ });
    this.scaleIncreaseButton = this.#page.getByRole('button', { name: /Increase portions|Zwiększ porcje/ });
    this.yieldDisplay = this.#page.getByTestId('recipe-yield-display');
    this.unitSelect = this.#page.getByLabel(/Display unit|Jednostka/);
    this.macroPill = this.#page.getByTestId('macro-pill');
    this.attributionImported = this.#page.getByTestId('recipe-attribution-imported');
    this.attributionOriginal = this.#page.getByTestId('recipe-attribution-original');
    this.sourceUrlLink = this.#page.getByTestId('recipe-source-url-link');
    this.sourceAuthorLink = this.#page.getByTestId('recipe-source-author-link');
    this.equipmentSection = this.#page.getByTestId('recipe-equipment-section');
    this.familyNote = this.#page.getByTestId('recipe-family-note');
    this.pantryBadge = this.#page.getByTestId('ingredient-pantry-badge');
    this.stepItems = this.#page.getByTestId('recipe-step-item');
    this.mealSlotBadges = this.#page.getByTestId('meal-slot-badge');
    this.startCookingButton = this.#page.getByTestId('recipe-start-cooking-button');
  }

  async createRecipeViaApi(payload: CreateRecipeInput): Promise<RecipeResponse> {
    const response = await this.#page.request.post('/api/recipes', { data: payload });
    if (!response.ok()) {
      const body = await response.text();
      throw new Error(`Failed to create E2E recipe (${response.status()}): ${body}`);
    }
    return RecipeResponseSchema.parse(await response.json());
  }

  async goto(): Promise<void> {
    await this.#page.goto('/recipes');
  }

  cardByTitle(title: string): Locator {
    return this.cards.filter({ hasText: title });
  }

  cardTag(card: Locator, tag: string): Locator {
    return card.getByText(tag).first();
  }

  cardPhotoFallback(card: Locator): Locator {
    return card.getByTestId('recipe-photo-fallback');
  }

  slotFilter(slot: 'all' | 'breakfast' | 'lunch_dinner' | 'supper' | 'snack_other'): Locator {
    return this.#page.getByTestId(`recipes-slot-filter-${slot}`);
  }

  tagFilter(tag: string): Locator {
    return this.#page.getByTestId(`recipes-tag-filter-${tag}`);
  }

  detailTagChip(tag: string): Locator {
    return this.#page.getByTestId(`recipe-detail-tag-${tag}`);
  }

  ingredientQuantities(): Locator {
    return this.#page.getByTestId('recipe-ingredient-quantity');
  }

  stepMentions(index: number): Locator {
    return this.stepItems.nth(index).getByTestId('step-mention-inline');
  }
}
