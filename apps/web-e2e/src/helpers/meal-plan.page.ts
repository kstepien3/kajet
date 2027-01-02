import type { Locator, Page } from '@playwright/test';

export type MealSlotId = 'breakfast' | 'lunch_dinner' | 'supper' | 'snack_other';
export type AddMealTab = 'recipes' | 'compound' | 'quick';

/** The planner renders the four Meal Slots in this chronological order. */
export const SLOT_ORDER: readonly MealSlotId[] = ['breakfast', 'lunch_dinner', 'supper', 'snack_other'];

export interface QuickKcalFormValues {
  name: string;
  kcal: string;
  proteinG?: string;
  carbsG?: string;
  fatG?: string;
}

export interface CompoundComponentFormValues {
  label: string;
  kcal: string;
  proteinG?: string;
  carbsG?: string;
  fatG?: string;
  grams?: string;
}

/**
 * Meal Plan planner page object: ISO week navigator, 7-day strip, the four Meal Slot
 * sections with their Dual-Portion / Compound / Quick Kcal cards, the docked MacroFooter,
 * and the Add-meal / Compound-builder dialogs.
 */
export class MealPlanPage {
  readonly weekPreviousButton: Locator;
  readonly weekNextButton: Locator;
  readonly weekTodayButton: Locator;
  readonly weekRangeLabel: Locator;
  readonly dayStripDays: Locator;
  readonly mealDots: Locator;
  readonly dayHeading: Locator;
  readonly historyBadge: Locator;
  readonly repeatDayButton: Locator;
  readonly quickKcalShortcut: Locator;
  readonly slotSections: Locator;
  readonly mealCards: Locator;
  readonly quickCards: Locator;
  readonly compoundCards: Locator;
  readonly mealCardTitles: Locator;
  readonly dialog: Locator;
  readonly addMealTabs: Locator;
  readonly tabRecipes: Locator;
  readonly tabCompound: Locator;
  readonly tabQuick: Locator;
  readonly addMealSearch: Locator;
  readonly addMealRecipeRows: Locator;
  readonly quickKcalForm: Locator;
  readonly quickNameInput: Locator;
  readonly quickKcalInput: Locator;
  readonly quickProteinInput: Locator;
  readonly quickCarbsInput: Locator;
  readonly quickFatInput: Locator;
  readonly quickSaveSwitch: Locator;
  readonly quickSubmitButton: Locator;
  readonly quickProductRows: Locator;
  readonly quickProductsEmpty: Locator;
  readonly quickProductsLoading: Locator;
  readonly compoundBuilder: Locator;
  readonly compoundBuilderLabel: Locator;
  readonly compoundSaveButton: Locator;
  readonly macroFooter: Locator;
  readonly macroFooterBars: Locator;
  readonly macroFooterLighterStrip: Locator;
  readonly checkLink: Locator;
  readonly macrosNote: Locator;
  readonly dockSlot: Locator;
  readonly cookingBanner: Locator;
  readonly repeatDayDialogBody: Locator;
  readonly repeatReplaceButton: Locator;
  readonly repeatAppendButton: Locator;
  readonly repeatCancelButton: Locator;
  readonly toasts: Locator;
  readonly savedProductsSection: Locator;
  readonly savedProductRows: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.weekPreviousButton = page.getByTestId('week-previous');
    this.weekNextButton = page.getByTestId('week-next');
    this.weekTodayButton = page.getByTestId('week-today');
    this.weekRangeLabel = page.getByTestId('week-range-label');
    this.dayStripDays = page.getByTestId('day-strip-day');
    this.mealDots = page.getByTestId('day-meal-dot');
    this.dayHeading = page.getByTestId('day-heading');
    this.historyBadge = page.getByTestId('history-badge');
    this.repeatDayButton = page.getByTestId('repeat-day-button');
    this.quickKcalShortcut = page.getByTestId('quick-kcal-shortcut');
    this.slotSections = page.getByTestId('meal-slot-section');
    this.mealCards = page.getByTestId('meal-card');
    this.quickCards = page.getByTestId('quick-kcal-card');
    this.compoundCards = page.getByTestId('compound-meal-card');
    this.mealCardTitles = page.getByTestId('meal-card-title');
    this.dialog = page.getByRole('dialog');
    this.addMealTabs = page.getByTestId('add-meal-tabs');
    this.tabRecipes = page.getByTestId('add-meal-tab-recipes');
    this.tabCompound = page.getByTestId('add-meal-tab-compound');
    this.tabQuick = page.getByTestId('add-meal-tab-quick');
    this.addMealSearch = page.getByTestId('add-meal-search');
    this.addMealRecipeRows = page.getByTestId('add-meal-recipe-row');
    this.quickKcalForm = page.getByTestId('quick-kcal-form');
    this.quickNameInput = page.getByTestId('quick-name').getByRole('textbox');
    this.quickKcalInput = page.getByTestId('quick-kcal').getByRole('spinbutton');
    this.quickProteinInput = page.getByTestId('quick-protein').getByRole('spinbutton');
    this.quickCarbsInput = page.getByTestId('quick-carbs').getByRole('spinbutton');
    this.quickFatInput = page.getByTestId('quick-fat').getByRole('spinbutton');
    this.quickSaveSwitch = page.getByTestId('quick-save-for-future').getByRole('switch');
    this.quickSubmitButton = page.getByTestId('quick-form-submit');
    this.quickProductRows = page.getByTestId('quick-product-row');
    this.quickProductsEmpty = page.getByTestId('quick-products-empty');
    this.quickProductsLoading = page.getByTestId('quick-products-loading');
    this.compoundBuilder = page.getByTestId('compound-meal-builder');
    this.compoundBuilderLabel = page.getByTestId('compound-meal-label').getByRole('textbox');
    this.compoundSaveButton = page.getByTestId('compound-save');
    this.macroFooter = page.getByTestId('macro-footer');
    this.macroFooterBars = page.getByTestId('macro-footer-bar');
    this.macroFooterLighterStrip = page.getByTestId('macro-footer-lighter-strip');
    this.checkLink = page.getByTestId('macro-footer-meta');
    this.macrosNote = page.getByTestId('macro-footer-macros-note');
    this.dockSlot = page.getByTestId('app-shell-dock-slot');
    this.cookingBanner = page.getByTestId('cooking-banner');
    this.repeatDayDialogBody = page.getByTestId('repeat-day-body');
    this.repeatReplaceButton = page.getByTestId('repeat-day-replace');
    this.repeatAppendButton = page.getByTestId('repeat-day-append');
    this.repeatCancelButton = page.getByTestId('repeat-day-cancel');
    this.toasts = page.getByTestId('zen-toast-item');
    this.savedProductsSection = page.getByTestId('saved-quick-products-section');
    this.savedProductRows = page.getByTestId('saved-product-row');
  }

  async goto(date?: string): Promise<void> {
    await this.#page.goto(date ? `/meal-plan?date=${date}` : '/meal-plan');
  }

  dayCellAt(index: number): Locator {
    return this.dayStripDays.nth(index);
  }

  slotSection(slot: MealSlotId): Locator {
    return this.slotSections.nth(SLOT_ORDER.indexOf(slot));
  }

  /**
   * The slot's add-meal trigger: the header "Add another" link when the slot has meals,
   * the in-box "Add meal" button when it is empty (prototype empty-slot language).
   */
  slotAddMealButton(slot: MealSlotId): Locator {
    return this.slotSection(slot).locator('[data-testid="slot-add-meal"], [data-testid="slot-empty-add-meal"]');
  }

  slotEmpty(slot: MealSlotId): Locator {
    return this.slotSection(slot).getByTestId('slot-empty');
  }

  /** Opens the unified AddMealToSlotDialog for one slot and waits for its tab bar. */
  async openSlotDialog(slot: MealSlotId): Promise<void> {
    await this.slotAddMealButton(slot).click();
    await this.addMealTabs.waitFor();
  }

  async switchToAddMealTab(tab: AddMealTab): Promise<void> {
    await this.addTabButton(tab).click();
  }

  addTabButton(tab: AddMealTab): Locator {
    switch (tab) {
      case 'recipes':
        return this.tabRecipes;
      case 'compound':
        return this.tabCompound;
      case 'quick':
        return this.tabQuick;
    }
  }

  recipeRow(title: string): Locator {
    return this.addMealRecipeRows.filter({ hasText: title });
  }

  /** Fills the Quick Kcal manual form (optionally toggling "Save for future use"). */
  async fillQuickKcalForm(values: QuickKcalFormValues, saveForFuture: boolean | null = null): Promise<void> {
    await this.quickNameInput.fill(values.name);
    await this.quickKcalInput.fill(values.kcal);
    if (values.proteinG !== undefined) await this.quickProteinInput.fill(values.proteinG);
    if (values.carbsG !== undefined) await this.quickCarbsInput.fill(values.carbsG);
    if (values.fatG !== undefined) await this.quickFatInput.fill(values.fatG);
    if (saveForFuture !== null) {
      const checked = (await this.quickSaveSwitch.getAttribute('aria-checked')) === 'true';
      if (checked !== saveForFuture) await this.quickSaveSwitch.click();
    }
  }

  async submitQuickKcalForm(): Promise<void> {
    await this.quickSubmitButton.click();
  }

  quickProductRow(name: string): Locator {
    return this.quickProductRows.filter({ hasText: name });
  }

  /** Builds a compound meal from scratch: opens the builder from the slot dialog's Compound tab. */
  async buildCompoundMeal(slot: MealSlotId, components: readonly CompoundComponentFormValues[]): Promise<void> {
    await this.openSlotDialog(slot);
    await this.switchToAddMealTab('compound');
    await this.#page.getByTestId('add-meal-open-compound').click();
    await this.compoundBuilder.waitFor();

    for (const [index, component] of components.entries()) {
      if (index > 0) await this.#page.getByTestId('compound-add-component').click();
      const row = this.compoundBuilderRowAt(index);
      await row.getByTestId('compound-source-adhoc').click();
      await row.getByTestId('compound-component-label').getByRole('textbox').fill(component.label);
      if (component.grams !== undefined) {
        await row.getByTestId('compound-component-grams').getByRole('spinbutton').fill(component.grams);
      }
      await row.getByTestId('compound-macro-kcal').getByRole('spinbutton').fill(component.kcal);
      if (component.proteinG !== undefined) {
        await row.getByTestId('compound-macro-protein').getByRole('spinbutton').fill(component.proteinG);
      }
      if (component.carbsG !== undefined) {
        await row.getByTestId('compound-macro-carbs').getByRole('spinbutton').fill(component.carbsG);
      }
      if (component.fatG !== undefined) {
        await row.getByTestId('compound-macro-fat').getByRole('spinbutton').fill(component.fatG);
      }
    }
    await this.compoundSaveButton.click();
  }

  compoundBuilderRowAt(index: number): Locator {
    return this.compoundBuilder.getByTestId(`compound-component-row-${index}`);
  }

  mealCardByTitle(title: string): Locator {
    return this.mealCards.filter({ has: this.#page.getByTestId('meal-card-title').filter({ hasText: title }) });
  }

  quickCardByTitle(title: string): Locator {
    return this.quickCards.filter({ has: this.#page.getByTestId('quick-kcal-title').filter({ hasText: title }) });
  }

  cookValue(card: Locator): Locator {
    return card.getByTestId('meal-cook-value');
  }

  async stepCookPortions(card: Locator, direction: 'increase' | 'decrease'): Promise<void> {
    const testId = direction === 'increase' ? 'meal-cook-increase' : 'meal-cook-decrease';
    await card.getByTestId(testId).click();
  }

  async stepCookCompound(card: Locator, direction: 'increase' | 'decrease'): Promise<void> {
    const testId = direction === 'increase' ? 'compound-cook-increase' : 'compound-cook-decrease';
    await card.getByTestId(testId).click();
  }

  eatValue(card: Locator): Locator {
    return card.getByTestId('meal-eat-value');
  }

  eatUnitSelect(card: Locator): Locator {
    return card.getByTestId('meal-eat-unit-select').getByRole('combobox');
  }

  async stepEatPortions(card: Locator, direction: 'increase' | 'decrease'): Promise<void> {
    const testId = direction === 'increase' ? 'meal-eat-increase' : 'meal-eat-decrease';
    await card.getByTestId(testId).click();
  }

  async setEatUnit(card: Locator, unit: string): Promise<void> {
    await this.eatUnitSelect(card).selectOption(unit);
  }

  async stepComponentGrams(card: Locator, componentLabel: string, direction: 'increase' | 'decrease'): Promise<void> {
    // Both gram stepper buttons carry the component label as their accessible name; the
    // decrease button precedes the value and the increase button follows it in DOM order.
    const buttons = card.getByRole('button', { name: componentLabel, exact: true });
    await (direction === 'increase' ? buttons.last() : buttons.first()).click();
  }

  componentGramValue(card: Locator, index: number): Locator {
    return card.getByTestId('compound-gram-value').nth(index);
  }

  /** The MacroFooter bar value text for one macro (bars render Kcal, Protein, Fat, Carbs in order). */
  macroBarValue(macro: 'kcal' | 'protein' | 'carbs' | 'fat'): Locator {
    const index = { kcal: 0, protein: 1, fat: 2, carbs: 3 }[macro];
    return this.macroFooterBars.nth(index).getByTestId('macro-footer-value');
  }

  async launchCooking(card: Locator): Promise<void> {
    await card.getByTestId('meal-card-cook').click();
  }

  mealEatingOutNote(card: Locator): Locator {
    return card.getByTestId('meal-card-eating-out-note');
  }

  async markEatingOut(card: Locator): Promise<void> {
    await card.getByTestId('meal-more-button').click();
    await card.getByTestId('meal-more-eating-out').click();
  }

  savedProductRow(name: string): Locator {
    return this.savedProductRows.filter({ hasText: name });
  }

  async addSavedProductToday(name: string): Promise<void> {
    await this.savedProductRow(name).getByTestId('saved-product-add').click();
  }

  toastWith(text: string | RegExp): Locator {
    return this.toasts.filter({ hasText: text });
  }
}
