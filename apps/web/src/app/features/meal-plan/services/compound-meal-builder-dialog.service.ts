import { inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import type { MealPlanEntryResponse, MealSlot } from '@kajet/shared-contracts';
import { type ZenDialogRef, ZenDialogService } from '@ui/dialog';

import { CompoundMealBuilderDialog } from '../components/compound-meal-builder-dialog/compound-meal-builder-dialog';

/**
 * Opens the Compound Meal builder for a new entry (create) or an existing compound
 * entry (More → Edit meal). Callers chain `.closed` to react after a successful save.
 */
@Service()
export class CompoundMealBuilderDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);

  openCreate(planDate: string, slot: MealSlot): ZenDialogRef<void> {
    return this.#dialog.open(CompoundMealBuilderDialog, {
      header: this.#transloco.translate('MEAL_PLAN.COMPOUND_TITLE_NEW'),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'lg',
      inputs: { config: { mode: 'create', planDate, slot } },
    });
  }

  openEdit(entry: MealPlanEntryResponse): ZenDialogRef<void> {
    return this.#dialog.open(CompoundMealBuilderDialog, {
      header: this.#transloco.translate('MEAL_PLAN.COMPOUND_TITLE_EDIT'),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'lg',
      inputs: { config: { mode: 'edit', entry } },
    });
  }
}
