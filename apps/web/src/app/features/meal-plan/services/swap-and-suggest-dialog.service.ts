import { inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import type { MealSlot } from '@kajet/shared-contracts';
import { MEAL_SLOT_META } from '@shared/components';
import { type ZenDialogRef, ZenDialogService } from '@ui/dialog';

import { SwapAndSuggestDialog } from '../components/swap-and-suggest-dialog/swap-and-suggest-dialog';

/**
 * Opens the Slice 5B Smart Suggestions dialog (issue #73) in one of its three modes. The
 * planner surfaces (Meal Slot sections, Meal Cards, Macro Footer) call these in Slice 5C/6.
 */
@Service()
export class SwapAndSuggestDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);

  /** Slot Suggestion mode: ranked candidates for one empty Meal Slot. */
  openSlotSuggestions(planDate: string, slot: MealSlot): ZenDialogRef<void> {
    return this.#dialog.open(SwapAndSuggestDialog, {
      header: this.#transloco.translate('MEAL_PLAN.SLOT_SUGGESTIONS_TITLE', { slot: this.#slotLabel(slot) }),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { mode: 'slot', planDate, slot, entryId: null },
    });
  }

  /** Swap mode: owned Recipe alternatives for a replaced entry. */
  openSwap(planDate: string, entryId: string, slot: MealSlot): ZenDialogRef<void> {
    return this.#dialog.open(SwapAndSuggestDialog, {
      header: this.#transloco.translate('MEAL_PLAN.SWAP_TITLE', { slot: this.#slotLabel(slot) }),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { mode: 'swap', planDate, slot, entryId },
    });
  }

  /** Lighter Swap mode: strictly lower-kcal candidates for one entry. */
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
