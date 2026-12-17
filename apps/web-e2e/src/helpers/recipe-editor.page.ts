import type { EquipmentType, MealSlot } from '@kajet/shared-contracts';
import type { Locator, Page } from '@playwright/test';

export class RecipeEditorPage {
  readonly pageHeading: Locator;
  readonly backButton: Locator;
  readonly titleInput: Locator;
  readonly activeTimeInput: Locator;
  readonly totalTimeInput: Locator;
  readonly baseServingsInput: Locator;
  readonly noteInput: Locator;
  readonly conversionsToggle: Locator;
  readonly yieldLabelInput: Locator;
  readonly gramsPerPortionInput: Locator;
  readonly tagInput: Locator;
  readonly tagAddButton: Locator;
  readonly originOriginalButton: Locator;
  readonly originImportedButton: Locator;
  readonly importedPrivacyLock: Locator;
  readonly sourceAuthorInput: Locator;
  readonly sourceAuthorUrlInput: Locator;
  readonly sourceUrlInput: Locator;
  readonly macrosSection: Locator;
  readonly macroKcalInput: Locator;
  readonly macroProteinInput: Locator;
  readonly macroCarbsInput: Locator;
  readonly macroFatInput: Locator;
  readonly pasteToggleButton: Locator;
  readonly pasteTextarea: Locator;
  readonly pasteApplyButton: Locator;
  readonly addIngredientButton: Locator;
  readonly addStepButton: Locator;
  readonly stepMentionAutocomplete: Locator;
  readonly stepMentionPopover: Locator;
  readonly stepMentionQtyInput: Locator;
  readonly stepsError: Locator;
  readonly submitButton: Locator;
  readonly submitErrorAlert: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.pageHeading = this.#page.getByRole('heading', { level: 1 });
    this.backButton = this.#page.getByTestId('editor-back-button');
    this.titleInput = this.#page.getByLabel(/Recipe title|Nazwa przepisu/);
    this.activeTimeInput = this.#page.getByLabel(/Active time|Czas pracy/);
    this.totalTimeInput = this.#page.getByLabel(/Total time|Czas łączny/);
    this.baseServingsInput = this.#page.getByLabel(/Base servings|Bazowe porcje/);
    this.noteInput = this.#page.getByLabel(/Family note|Notatka rodzinna/);
    this.conversionsToggle = this.#page.getByTestId('editor-conversions-toggle');
    this.yieldLabelInput = this.#page.getByLabel(/Yield description|Opis wydajności/);
    this.gramsPerPortionInput = this.#page.getByLabel(/Grams per portion|Gramów na porcję/);
    this.tagInput = this.#page.getByLabel(/Add custom tag|Dodaj własny tag/);
    this.tagAddButton = this.#page.getByTestId('editor-tag-add');
    this.originOriginalButton = this.#page.getByTestId('editor-origin-original');
    this.originImportedButton = this.#page.getByTestId('editor-origin-imported');
    this.importedPrivacyLock = this.#page.getByTestId('editor-imported-privacy-lock');
    this.sourceAuthorInput = this.#page.getByLabel(
      /Family author|Author \(optional\)|Autor z rodziny|Autor \(opcjonalnie\)/
    );
    this.sourceAuthorUrlInput = this.#page.getByLabel(/Author link|Link do autora/);
    this.sourceUrlInput = this.#page.getByLabel(/Source link|Link do oryginału/);
    this.macrosSection = this.#page.getByTestId('recipe-editor-macros-section');
    this.macroKcalInput = this.#page.getByLabel(/Calories \(kcal\)|Kalorie \(kcal\)/);
    this.macroProteinInput = this.#page.getByLabel(/Protein \(g\)|Białko \(g\)/);
    this.macroCarbsInput = this.#page.getByLabel(/Carbs \(g\)|Węglowodany \(g\)/);
    this.macroFatInput = this.#page.getByLabel(/Fat \(g\)|Tłuszcze \(g\)/);
    this.pasteToggleButton = this.#page.getByTestId('editor-paste-ingredients-toggle');
    this.pasteTextarea = this.#page.getByLabel(/Paste ingredient lines|Wklej linie ze składnikami/);
    this.pasteApplyButton = this.#page.getByTestId('editor-paste-apply');
    this.addIngredientButton = this.#page.getByTestId('editor-add-ingredient');
    this.addStepButton = this.#page.getByTestId('editor-add-step');
    this.stepMentionAutocomplete = this.#page.getByTestId('step-mention-autocomplete');
    this.stepMentionPopover = this.#page.getByTestId('step-mention-popover');
    this.stepMentionQtyInput = this.stepMentionPopover.getByLabel(/Amount in this step|Ilość w tym kroku/);
    this.stepsError = this.#page.getByTestId('editor-steps-error');
    this.submitButton = this.#page.getByTestId('recipe-editor-submit');
    this.submitErrorAlert = this.#page.getByTestId('recipe-editor-submit-error');
  }

  async gotoNew(): Promise<void> {
    await this.#page.goto('/recipes/new');
  }

  async openConversions(): Promise<void> {
    await this.conversionsToggle.click();
  }

  slotButton(slot: MealSlot): Locator {
    return this.#page.getByTestId(`editor-slot-${slot}`);
  }

  equipmentButton(type: EquipmentType): Locator {
    return this.#page.getByTestId(`editor-equipment-${type}`);
  }

  suggestedTagButton(tag: string): Locator {
    return this.#page.getByTestId(`editor-suggested-tag-${tag}`);
  }

  tagChip(tag: string): Locator {
    return this.#page.getByTestId(`editor-tag-chip-${tag}`);
  }

  ingredientNameInput(index: number): Locator {
    return this.#page.getByTestId(`editor-ingredient-row-${index}`).getByLabel(/Ingredient name|Nazwa składnika/);
  }

  ingredientQtyInput(index: number): Locator {
    return this.#page.getByTestId(`editor-ingredient-row-${index}`).getByLabel(/Quantity|Ilość/);
  }

  ingredientPantrySwitch(index: number): Locator {
    return this.#page.getByTestId(`editor-ingredient-row-${index}`).getByRole('switch');
  }

  stepLabelInput(index: number): Locator {
    return this.#page.getByTestId(`editor-step-row-${index}`).getByLabel(/Step label|Etykieta kroku/);
  }

  stepTimerInput(index: number): Locator {
    return this.#page
      .getByTestId(`editor-step-row-${index}`)
      .getByLabel(/Timer \(hh:mm:ss\)|Minutnik \(godz:min:sek\)/);
  }

  stepTimerBadInputHint(index: number): Locator {
    return this.#page.getByTestId(`editor-step-row-${index}`).getByTestId('zen-input-bad-input');
  }

  stepDescriptionInput(index: number): Locator {
    return this.#page.getByTestId(`editor-step-row-${index}`).getByLabel(/Step description|Opis kroku/);
  }

  stepIngredientChips(index: number): Locator {
    return this.#page.getByTestId(new RegExp(`^editor-step-${index}-ing-`));
  }

  stepMentionTokens(index: number): Locator {
    return this.#page.getByTestId(`editor-step-row-${index}`).getByTestId('step-mention-token');
  }

  stepDependencySelect(index: number): Locator {
    return this.#page
      .getByTestId(`editor-step-row-${index}`)
      .getByLabel(/Depends on earlier step|Zależy od wcześniejszego kroku/);
  }

  stepMentionOption(name: RegExp | string): Locator {
    return this.stepMentionAutocomplete.getByRole('option', { name });
  }

  validationText(message: string): Locator {
    return this.#page.getByText(message);
  }
}
