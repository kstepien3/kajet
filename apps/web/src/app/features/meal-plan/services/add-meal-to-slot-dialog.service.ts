import { inject, Injectable } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import type { MealSlot } from '@kajet/shared-contracts';
import { MEAL_SLOT_META } from '@shared/components';
import { type ZenDialogRef, ZenDialogService } from '@ui/dialog';

import { AddMealToSlotDialog } from '../components/add-meal-to-slot-dialog/add-meal-to-slot-dialog';

@Injectable({ providedIn: 'root' })
export class AddMealToSlotDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);

  open(planDate: string, slot: MealSlot): ZenDialogRef<void> {
    const slotLabel: string = this.#transloco.translate(MEAL_SLOT_META[slot].labelKey);
    return this.#dialog.open(AddMealToSlotDialog, {
      header: this.#transloco.translate('MEAL_PLAN.ADD_MEAL_TITLE', { slot: slotLabel }),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      data: { planDate, slot },
    });
  }
}
