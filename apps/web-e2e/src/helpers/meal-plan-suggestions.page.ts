import type { Locator, Page } from '@playwright/test';

import {
  type ApplySuggestedDayInput,
  type SuggestDayResponse,
  SuggestDayResponseSchema,
} from '@kajet/shared-contracts';

import { type MealSlotId, SLOT_ORDER } from './meal-plan.page';

const SLOT_SUGGESTIONS_URL = '/api/meal-plans/suggestions/slot';
const LIGHTER_SWAPS_URL = '/api/meal-plans/suggestions/lighter';
const SUGGESTED_DAY_URL = '/api/meal-plans/suggestions/day';
const SUGGESTED_DAY_APPLY_URL = `${SUGGESTED_DAY_URL}/apply`;

type AppliedDayPick = ApplySuggestedDayInput['picks'][number];

function isSuggestedDayPreview(request: { method(): string; url(): string }): boolean {
  return (
    request.method() === 'POST' &&
    request.url().includes(SUGGESTED_DAY_URL) &&
    !request.url().includes(SUGGESTED_DAY_APPLY_URL)
  );
}

function isSuggestedDayPreviewResponse(response: { request(): { method(): string; url(): string } }): boolean {
  return isSuggestedDayPreview(response.request());
}

/** Page object for empty-slot Suggest, card Swap, Lighter Swap, and Suggest Day dialogs. */
export class MealPlanSuggestionsPage {
  readonly suggestDayButton: Locator;
  readonly suggestDayDialog: Locator;
  readonly suggestDayRows: Locator;
  readonly suggestDayRowMacros: Locator;
  readonly suggestDayTotals: Locator;
  readonly suggestDayTotalsValue: Locator;
  readonly suggestDayTotalsGoal: Locator;
  readonly suggestDayModeToggle: Locator;
  readonly suggestDayModeReplace: Locator;
  readonly suggestDayModeFill: Locator;
  readonly suggestDayShuffle: Locator;
  readonly suggestDayApply: Locator;
  readonly suggestDayAllFilledNote: Locator;
  readonly swapSuggestDialog: Locator;
  readonly swapSuggestRows: Locator;
  readonly swapSuggestShuffle: Locator;
  readonly swapSuggestCalloutTitle: Locator;
  readonly swapSuggestCalloutKcal: Locator;
  readonly swapSuggestTargetSelect: Locator;
  readonly dialogCloseButton: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.suggestDayButton = page.getByTestId('suggest-day-button');
    this.suggestDayDialog = page.getByTestId('suggest-day-dialog');
    this.suggestDayRows = this.suggestDayDialog.getByTestId('suggest-day-row');
    this.suggestDayRowMacros = this.suggestDayDialog.getByTestId('suggest-day-row-macros');
    this.suggestDayTotals = this.suggestDayDialog.getByTestId('suggest-day-totals');
    this.suggestDayTotalsValue = this.suggestDayDialog.getByTestId('suggest-day-totals-value');
    this.suggestDayTotalsGoal = this.suggestDayDialog.getByTestId('suggest-day-totals-goal');
    this.suggestDayModeToggle = page.getByTestId('suggest-day-mode-toggle');
    this.suggestDayModeReplace = page.getByTestId('suggest-day-mode-replace');
    this.suggestDayModeFill = page.getByTestId('suggest-day-mode-fill');
    this.suggestDayShuffle = page.getByTestId('suggest-day-shuffle');
    this.suggestDayApply = page.getByTestId('suggest-day-apply');
    this.suggestDayAllFilledNote = page.getByTestId('suggest-day-all-filled');
    this.swapSuggestDialog = page.getByTestId('swap-suggest-dialog');
    this.swapSuggestRows = this.swapSuggestDialog.getByTestId('swap-suggest-row');
    this.swapSuggestShuffle = page.getByTestId('swap-suggest-shuffle');
    this.swapSuggestCalloutTitle = page.getByTestId('swap-suggest-callout-title');
    this.swapSuggestCalloutKcal = page.getByTestId('swap-suggest-callout-kcal');
    this.swapSuggestTargetSelect = page.getByTestId('swap-suggest-target-select');
    this.dialogCloseButton = page.getByRole('dialog').getByRole('button', { name: 'Close' });
  }

  slotSuggestButton(slot: MealSlotId): Locator {
    return this.#page.getByTestId('meal-slot-section').nth(SLOT_ORDER.indexOf(slot)).getByTestId('slot-empty-suggest');
  }

  /** Opens the day-header Suggest Day dialog and waits for its shell to render. */
  async openSuggestDayDialog(): Promise<void> {
    await this.suggestDayButton.click();
    await this.suggestDayDialog.waitFor();
  }

  suggestDayRowMatching(text: string): Locator {
    return this.suggestDayRows.filter({ hasText: text });
  }

  /** Clicks Shuffle and resolves with the re-fetched preview response. */
  async shuffleSuggestedDay(): Promise<SuggestDayResponse> {
    const responsePromise = this.waitForSuggestedDayResponse();
    await this.suggestDayShuffle.click();
    return responsePromise;
  }

  /** Switches Replace full day / Fill empty slots only and waits for the re-fetched preview. */
  async selectSuggestDayMode(mode: 'replace' | 'fill_empty'): Promise<void> {
    const response = this.#page.waitForResponse(isSuggestedDayPreviewResponse);
    await (mode === 'replace' ? this.suggestDayModeReplace : this.suggestDayModeFill).click();
    await response;
  }

  /** Resolves with the seed of the next Suggest Day preview request the browser fires. */
  waitForSuggestedDaySeed(): Promise<number> {
    return this.#page
      .waitForRequest(request => isSuggestedDayPreview(request))
      .then(request => (JSON.parse(request.postData() ?? '{}') as { seed?: number }).seed ?? -1);
  }

  /** Resolves with the next Suggest Day preview response (picks, occupied slots, totals). */
  waitForSuggestedDayResponse(): Promise<SuggestDayResponse> {
    return this.#page
      .waitForResponse(isSuggestedDayPreviewResponse)
      .then(async response => SuggestDayResponseSchema.parse(await response.json()));
  }

  /** Resolves with the exact `{ slot, recipeId }[]` list the Apply CTA posts. */
  waitForSuggestedDayApplyPicks(): Promise<readonly AppliedDayPick[]> {
    return this.#page
      .waitForRequest(request => request.method() === 'POST' && request.url().includes(SUGGESTED_DAY_APPLY_URL))
      .then(request => (JSON.parse(request.postData() ?? '{}') as { picks?: AppliedDayPick[] }).picks ?? []);
  }

  /** Opens the empty-slot Suggest dialog and waits for the suggestion shell. */
  async openSlotSuggestions(slot: MealSlotId): Promise<void> {
    await this.slotSuggestButton(slot).click();
    await this.swapSuggestDialog.waitFor();
  }

  suggestionRow(title: string): Locator {
    return this.swapSuggestRows.filter({ hasText: title });
  }

  /** The rendered suggestion rows' full text, in order (title, time, macros, action label). */
  async suggestionRowTexts(): Promise<readonly string[]> {
    return this.swapSuggestRows.allInnerTexts();
  }

  /** Clicks Shuffle and waits for the re-fetched suggestion list to render. */
  async shuffleSuggestions(): Promise<void> {
    const response = this.#page.waitForResponse(request => request.url().includes(SLOT_SUGGESTIONS_URL));
    await this.swapSuggestShuffle.click();
    await response;
    await this.swapSuggestRows.first().waitFor();
  }

  /** Resolves with the seed of the next Slot Suggestion request the browser fires. */
  waitForSlotSuggestionSeed(): Promise<number> {
    return this.#page
      .waitForRequest(request => request.url().includes(SLOT_SUGGESTIONS_URL))
      .then(request => Number(new URL(request.url()).searchParams.get('seed')));
  }

  /** Opens the Swap dialog from a Recipe or Compound Meal card footer. */
  async openSwapFromCard(card: Locator, swapTestId: 'meal-card-swap' | 'compound-card-swap'): Promise<void> {
    await card.getByTestId(swapTestId).click();
    await this.swapSuggestDialog.waitFor();
  }

  lighterTargetSelect(): Locator {
    return this.swapSuggestTargetSelect.getByRole('combobox');
  }

  /** Retargets the Lighter Swap dialog and waits for the re-fetched candidate list. */
  async selectLighterTarget(entryId: string): Promise<void> {
    const response = this.#page.waitForResponse(request => request.url().includes(LIGHTER_SWAPS_URL));
    await this.lighterTargetSelect().selectOption(entryId);
    await response;
  }

  async closeDialog(): Promise<void> {
    await this.dialogCloseButton.click();
  }

  /** Returns ids of any elements inside the open dialog whose vertical content overflows. */
  async dialogOverflowingIds(): Promise<readonly string[]> {
    return this.#page.getByRole('dialog').evaluate(dialog =>
      [dialog, ...dialog.querySelectorAll('*')]
        .map(element => ({
          id:
            element.getAttribute('data-testid') ??
            element.closest('[data-testid]')?.getAttribute('data-testid') ??
            element.tagName.toLowerCase(),
          overflow: element.scrollHeight - element.clientHeight,
        }))
        .filter(entry => entry.overflow > 1)
        .map(entry => entry.id)
    );
  }
}
