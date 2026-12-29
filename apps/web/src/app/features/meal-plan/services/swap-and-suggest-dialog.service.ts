import { inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import type { MealSlot } from '@kajet/shared-contracts';
import { MEAL_SLOT_META } from '@shared/components';
import { type ZenDialogRef, ZenDialogService } from '@ui/dialog';

import { SwapAndSuggestDialog } from '../components/swap-and-suggest-dialog/swap-and-suggest-dialog';

@Service()
export class SwapAndSuggestDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);

  openSlotSuggestions(planDate: string, slot: MealSlot): ZenDialogRef<void> {
    return this.#dialog.open(SwapAndSuggestDialog, {
      header: this.#transloco.translate('MEAL_PLAN.SLOT_SUGGESTIONS_TITLE', { slot: this.#slotLabel(slot) }),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { mode: 'slot', planDate, slot, entryId: null },
    });
  }

  openSwap(planDate: string, entryId: string, slot: MealSlot): ZenDialogRef<void> {
    return this.#dialog.open(SwapAndSuggestDialog, {
      header: this.#transloco.translate('MEAL_PLAN.SWAP_TITLE', { slot: this.#slotLabel(slot) }),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { mode: 'swap', planDate, slot, entryId },
    });
  }

  openLighter(planDate: string, entryId: string): ZenDialogRef<void> {
    return this.#dialog.open(SwapAndSuggestDialog, {
      header: this.#transloco.translate('MEAL_PLAN.LIGHTER_TITLE'),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { mode: 'lighter', planDate, slot: null, entryId },
    });
  }

  #slotLabel(slot: MealSlot): string {
    return this.#transloco.translate(MEAL_SLOT_META[slot].labelKey);
  }
}
