import type { Locator, Page } from '@playwright/test';

/** Parses a `MM:SS` / `HH:MM:SS` countdown display into whole seconds. */
export function parseCountdownSeconds(text: string): number {
  return text
    .split(':')
    .map(Number)
    .reduce((total, part) => total * 60 + part, 0);
}

/** Parses the trailing `MM:SS` / `HH:MM:SS` countdown out of a longer label (timer pill, banner chip). */
export function parseTrailingCountdownSeconds(text: string): number {
  const match = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*$/.exec(text);
  if (!match) throw new Error(`No countdown found in label: "${text}"`);
  return parseCountdownSeconds(match[0].trim());
}

/**
 * Parses the inline countdown out of the Step Dependency banner copy, which ends with the word
 * "left" (`"This step waits on Step 1 (Simmer sauce) — 06:00 left"`), so the trailing-label
 * parser cannot see it.
 */
export function parseDependencyBannerCountdownSeconds(text: string): number {
  const match = /(\d{1,2}:\d{2}(?::\d{2})?)/.exec(text);
  if (!match) throw new Error(`No dependency countdown found in banner text: "${text}"`);
  return parseCountdownSeconds(match[1]);
}

/**
 * Cooking Mode (`/cook/:id`) page object: header, step card, Step Dependency banner,
 * Background Timer bar, footer navigation, the session confirm dialog, and the all-steps sheet.
 */
export class CookingModePage {
  readonly header: Locator;
  readonly stepCounter: Locator;
  readonly stepText: Locator;
  readonly stepIngredientsPanel: Locator;
  readonly stepIngredientRows: Locator;
  readonly stepIngredientQuantities: Locator;
  readonly stepMentions: Locator;
  readonly timerCard: Locator;
  readonly timerCountdown: Locator;
  readonly timerToggleButton: Locator;
  readonly timerResetButton: Locator;
  readonly timerEditButton: Locator;
  readonly timerEditInputHours: Locator;
  readonly timerEditInputMinutes: Locator;
  readonly timerEditInputSeconds: Locator;
  readonly timerSaveButton: Locator;
  readonly timerCancelEditButton: Locator;
  readonly timerBar: Locator;
  readonly timerPills: Locator;
  readonly timerPillJump: Locator;
  readonly timerPillLabels: Locator;
  readonly timerPillDismissButton: Locator;
  readonly previousButton: Locator;
  readonly nextButton: Locator;
  readonly finishButton: Locator;
  readonly dependencyBanner: Locator;
  readonly dependencyBannerText: Locator;
  readonly dependencyJumpButton: Locator;
  readonly allStepsButton: Locator;
  readonly minimizeButton: Locator;
  readonly notesButton: Locator;
  readonly notesIndicator: Locator;
  readonly notesDialog: Locator;
  readonly notesDisplay: Locator;
  readonly notesTextarea: Locator;
  readonly notesEditButton: Locator;
  readonly notesSaveButton: Locator;
  readonly sheet: Locator;
  readonly sheetDialog: Locator;
  readonly sheetSteps: Locator;
  readonly sheetCloseButton: Locator;
  readonly closeButton: Locator;
  readonly muteButton: Locator;
  readonly kcalText: Locator;
  readonly toastItems: Locator;
  readonly confirmDialog: Locator;
  readonly confirmAcceptButton: Locator;
  readonly confirmCancelButton: Locator;
  readonly retiredPreviewLocators: readonly Locator[];
  readonly retiredMarkDoneButton: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.header = this.#page.getByTestId('cooking-header');
    this.stepCounter = this.#page.getByTestId('cooking-step-counter');
    this.stepText = this.#page.getByTestId('cooking-step-text');
    this.stepIngredientsPanel = this.#page.getByTestId('cooking-step-ingredients');
    this.stepIngredientRows = this.#page.getByTestId('cooking-step-ingredient-row');
    this.stepIngredientQuantities = this.#page.getByTestId('cooking-step-ingredient-quantity');
    this.stepMentions = this.#page.getByTestId('cooking-step-mention');
    this.timerCard = this.#page.getByTestId('cooking-timer-card');
    this.timerCountdown = this.#page.getByTestId('cooking-timer-countdown');
    this.timerToggleButton = this.#page.getByTestId('cooking-timer-toggle-button');
    this.timerResetButton = this.#page.getByTestId('cooking-timer-reset-button');
    this.timerEditButton = this.#page.getByTestId('cooking-timer-edit-button');
    this.timerEditInputHours = this.#page.getByTestId('cooking-timer-edit-input-hours').getByRole('textbox');
    this.timerEditInputMinutes = this.#page.getByTestId('cooking-timer-edit-input-minutes').getByRole('textbox');
    this.timerEditInputSeconds = this.#page.getByTestId('cooking-timer-edit-input-seconds').getByRole('textbox');
    this.timerSaveButton = this.#page.getByTestId('cooking-timer-save-button');
    this.timerCancelEditButton = this.#page.getByTestId('cooking-timer-cancel-edit-button');
    this.timerBar = this.#page.getByTestId('cooking-timer-bar');
    this.timerPills = this.#page.getByTestId('cooking-timer-pill');
    this.timerPillJump = this.#page.getByTestId('cooking-timer-pill-jump');
    this.timerPillLabels = this.#page.getByTestId('cooking-timer-pill-label');
    this.timerPillDismissButton = this.#page.getByTestId('cooking-timer-pill-dismiss');
    this.previousButton = this.#page.getByTestId('cooking-previous-button');
    this.nextButton = this.#page.getByTestId('cooking-next-button');
    this.finishButton = this.#page.getByTestId('cooking-finish-button');
    this.dependencyBanner = this.#page.getByTestId('cooking-dependency-banner');
    this.dependencyBannerText = this.#page.getByTestId('cooking-dependency-text');
    this.dependencyJumpButton = this.#page.getByTestId('cooking-dependency-jump-button');
    this.allStepsButton = this.#page.getByTestId('cooking-all-steps-button');
    this.minimizeButton = this.#page.getByTestId('cooking-minimize-button');
    this.notesButton = this.#page.getByTestId('cooking-notes-button');
    this.notesIndicator = this.#page.getByTestId('cooking-notes-indicator');
    this.notesDialog = this.#page.getByTestId('cooking-notes-dialog');
    this.notesDisplay = this.#page.getByTestId('cooking-notes-display');
    this.notesTextarea = this.#page.getByTestId('cooking-notes-textarea').getByRole('textbox');
    this.notesEditButton = this.#page.getByTestId('cooking-notes-edit-button');
    this.notesSaveButton = this.#page.getByTestId('cooking-notes-save-button');
    this.sheet = this.#page.getByTestId('cooking-sheet');
    // The All steps rows live inside a centered native <dialog> attached to document.body; the
    // sheet is that dialog. The header close button belongs to the shared ZenDialog primitive
    // (no testid), so the spec reaches it by role inside the sheet dialog.
    this.sheetDialog = this.#page.getByRole('dialog').filter({ has: this.sheet });
    this.sheetSteps = this.#page.getByTestId('cooking-sheet-step');
    this.sheetCloseButton = this.sheetDialog.getByRole('button', { name: /Close|Zamknij/ });
    this.closeButton = this.#page.getByTestId('cooking-close-button');
    this.muteButton = this.#page.getByTestId('cooking-mute-button');
    this.kcalText = this.#page.getByText(/kcal/i);
    this.toastItems = this.#page.getByTestId('zen-toast-item');
    this.confirmDialog = this.#page.getByRole('dialog');
    this.confirmAcceptButton = this.#page.getByTestId('cooking-session-confirm-accept-button');
    this.confirmCancelButton = this.#page.getByTestId('cooking-session-confirm-cancel-button');
    this.retiredPreviewLocators = [
      this.#page.getByTestId('cooking-back-to-latest-button'),
      this.#page.getByTestId('cooking-preview-badge'),
      this.#page.getByTestId('cooking-preview-live'),
    ];
    this.retiredMarkDoneButton = this.#page.getByTestId('cooking-mark-done-button');
  }

  sheetStep(index: number): Locator {
    return this.sheetSteps.nth(index);
  }

  /** The timer card countdown parsed to whole seconds (`MM:SS` and `HH:MM:SS` alike). */
  async countdownSeconds(): Promise<number> {
    return parseCountdownSeconds((await this.timerCountdown.textContent()) ?? '');
  }

  /** The polite live region that carries the timer-finished announcement (zen toast stack). */
  politeAnnouncements(): Locator {
    return this.#page.getByTestId('zen-toast-stack');
  }
}
