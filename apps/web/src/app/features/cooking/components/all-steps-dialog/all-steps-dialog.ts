import { Component, computed, inject, input } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import { ZenIcon } from '@ui/icon';
import { CheckIcon, ClockIcon } from '@ui/icon/icons';

import { sheetTimerBadge } from '../../cooking-timer';
import type { SheetStepView } from '../../views/cooking-mode/cooking-mode.types';

/** One rendered row: the resolved title and timer badge text, ready for the template. */
interface RenderedSheetStep extends SheetStepView {
  readonly title: string;
  readonly timerBadgeText: string | null;
}

/**
 * The centered All-steps modal opened from the Cooking Mode header: a read-only list of every
 * micro-step with its number badge, title, timer badge, and step text. Rows never navigate.
 */
@Component({
  selector: 'app-all-steps-dialog',
  imports: [ZenIcon],
  templateUrl: './all-steps-dialog.html',
  styleUrl: './all-steps-dialog.scss',
})
export class AllStepsDialog {
  readonly steps = input.required<readonly SheetStepView[]>();
  readonly currentStepId = input<string | null>(null);

  protected readonly checkIcon = CheckIcon;
  protected readonly clockIcon = ClockIcon;

  /**
   * The rows with copy resolved: the title is the distinct label or the translated "Step N"
   * fallback (a row never starts with an orphaned timer pill), and the timer badge reads raw
   * minutes below one hour, human-readable hours from one hour up.
   */
  protected readonly rows = computed<readonly RenderedSheetStep[]>(() => {
    void this.#transloco.activeLang();
    return this.steps().map(item => ({
      ...item,
      title: item.label || this.#transloco.translate('RECIPES.STEP_DEFAULT_LABEL', { number: item.number }),
      timerBadgeText: item.timerMinutes ? this.#resolveTimerBadge(item.timerMinutes) : null,
    }));
  });

  readonly #transloco = inject(TranslocoService);

  #resolveTimerBadge(timerMinutes: number): string {
    const { key, params } = sheetTimerBadge(timerMinutes);
    return this.#transloco.translate(key, params);
  }
}
