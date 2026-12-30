import { Component, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import type { MealPlanEntryResponse } from '@kajet/shared-contracts';
import { MacroPill } from '@shared/components';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { PencilIcon, Trash2Icon, ZapIcon } from '@ui/icon/icons';

import { QuickKcalEditDialogService } from '../../services/quick-kcal-edit-dialog.service';
import { MealPlanStore } from '../../store/meal-plan.store';

/**
 * Quick Kcal card for one quick Meal Plan Entry (Macro Mode only): title, snapshotted
 * macros, and compact Edit / Remove actions. Never offers Cook or the Eating Out toggle.
 */
@Component({
  selector: 'app-quick-kcal-card',
  imports: [TranslocoPipe, ZenButton, ZenIcon, MacroPill],
  templateUrl: './quick-kcal-card.html',
  styleUrl: './quick-kcal-card.scss',
})
export class QuickKcalCard {
  readonly entry = input.required<MealPlanEntryResponse>();
  readonly isMacroMode = input(false);

  protected readonly zapIcon = ZapIcon;
  protected readonly pencilIcon = PencilIcon;
  protected readonly trashIcon = Trash2Icon;

  readonly #mealPlanStore = inject(MealPlanStore);
  readonly #editDialog = inject(QuickKcalEditDialogService);

  protected editEntry(): void {
    this.#editDialog.openEdit(this.entry());
  }

  protected removeEntry(): void {
    this.#mealPlanStore.removeEntry(this.entry().id);
  }
}
