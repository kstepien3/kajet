import { inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import type { MealSlot } from '@kajet/shared-contracts';
import { MEAL_SLOT_META } from '@shared/components';
import { type ZenDialogRef, ZenDialogService } from '@ui/dialog';

import { AddMealToSlotDialog } from '../components/add-meal-to-slot-dialog/add-meal-to-slot-dialog';

@Service()
export class AddMealToSlotDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);

  open(planDate: string, slot: MealSlot): ZenDialogRef<void> {
    const slotLabel: string = this.#transloco.translate(MEAL_SLOT_META[slot].labelKey);
    return this.#dialog.open(AddMealToSlotDialog, {
      header: this.#transloco.translate('MEAL_PLAN.ADD_MEAL_TITLE', { slot: slotLabel }),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { planDate, slot },
    });
  }

  /**
   * The day-header Quick Kcal shortcut (Macro Mode only): opens the picker on the Quick
   * tab, pre-selecting the Snack slot as the one-tap target.
   */
  openQuick(planDate: string): ZenDialogRef<void> {
    return this.#dialog.open(AddMealToSlotDialog, {
      header: this.#transloco.translate('MEAL_PLAN.QUICK_TITLE'),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { planDate, slot: 'snack_other', initialTab: 'quick' },
    });
  }
}
