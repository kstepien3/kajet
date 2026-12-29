import { inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import type { MealPlanEntryResponse } from '@kajet/shared-contracts';
import { type ZenDialogRef, ZenDialogService } from '@ui/dialog';

import { QuickKcalEditDialog } from '../components/quick-kcal-edit-dialog/quick-kcal-edit-dialog';

/** Opens the compact Quick Kcal macros editor (the Quick Kcal card's Edit action). */
@Service()
export class QuickKcalEditDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);

  openEdit(entry: MealPlanEntryResponse): ZenDialogRef<void> {
    return this.#dialog.open(QuickKcalEditDialog, {
      header: this.#transloco.translate('MEAL_PLAN.QUICK_EDIT_TITLE'),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { entry },
    });
  }
}
