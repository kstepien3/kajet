import { inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import { type ZenDialogRef, ZenDialogService } from '@ui/dialog';
import { SparklesIcon } from '@ui/icon/icons';

import { SuggestDayDialog } from '../components/suggest-day-dialog/suggest-day-dialog';

@Service()
export class SuggestDayDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);

  open(planDate: string): ZenDialogRef<void> {
    return this.#dialog.open(SuggestDayDialog, {
      header: this.#transloco.translate('MEAL_PLAN.SUGGEST_DAY_TITLE'),
      icon: SparklesIcon,
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { planDate },
    });
  }
}
