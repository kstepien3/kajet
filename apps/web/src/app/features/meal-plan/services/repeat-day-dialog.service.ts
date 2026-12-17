import { inject, Injectable } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import type { RepeatDayMode } from '@kajet/shared-contracts';
import { type ZenDialogRef, ZenDialogService } from '@ui/dialog';

import { RepeatDayDialog } from '../components/repeat-day-dialog/repeat-day-dialog';

@Injectable({ providedIn: 'root' })
export class RepeatDayDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);

  /** Resolves to the chosen mode, or `null` when the user cancels. */
  open(): ZenDialogRef<RepeatDayMode | null> {
    return this.#dialog.open<RepeatDayDialog, unknown, RepeatDayMode | null>(RepeatDayDialog, {
      header: this.#transloco.translate('MEAL_PLAN.REPEAT_TITLE'),
      closeLabel: this.#transloco.translate('COMMON.CANCEL'),
      size: 'sm',
    });
  }
}
