import { inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { type ZenDialogRef, ZenDialogService } from '@ui/dialog';
import { SparklesIcon } from '@ui/icon/icons';

import { SuggestDayDialog } from '../components/suggest-day-dialog/suggest-day-dialog';

@Service()
export class SuggestDayDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);

  // `marker` keeps keys visible to the i18n key manager.
  readonly #titleKey = marker('MEAL_PLAN.SUGGEST_DAY_TITLE');

  open(planDate: string): ZenDialogRef<void> {
    return this.#dialog.open(SuggestDayDialog, {
      header: this.#transloco.translate(this.#titleKey),
      icon: SparklesIcon,
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { planDate },
    });
  }
}
