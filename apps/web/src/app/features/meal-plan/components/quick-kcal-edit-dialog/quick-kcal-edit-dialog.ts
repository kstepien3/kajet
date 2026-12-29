import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { type FieldTree, form, FormField, FormRoot, submit } from '@angular/forms/signals';
import { TranslocoPipe } from '@jsverse/transloco';

import type { MealPlanEntryResponse } from '@kajet/shared-contracts';
import { applyZodSchema, errorsWhenDirtyOrTouched } from '@shared/forms';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_REF, type ZenDialogRef } from '@ui/dialog';
import { ZenInput } from '@ui/input';

import {
  createQuickMacrosFormSchema,
  entryToQuickMacrosModel,
  type QuickMacrosFormModel,
  quickMacrosModelToMacros,
} from '../../models/quick-kcal.form';
import { MealPlanStore } from '../../store/meal-plan.store';

/**
 * Compact editor for one Quick Kcal entry's macros (the card's Edit action): the four
 * manual fields validated by `createQuickMacrosFormSchema` through Signal Forms, saved
 * with a `quickMacros`-only PATCH.
 */
@Component({
  selector: 'app-quick-kcal-edit-dialog',
  imports: [TranslocoPipe, FormRoot, FormField, ZenAlert, ZenButton, ZenInput],
  templateUrl: './quick-kcal-edit-dialog.html',
  styleUrl: './quick-kcal-edit-dialog.scss',
})
export class QuickKcalEditDialog {
  /** The quick entry being edited; passed via `options.inputs` by the dialog service. */
  readonly entry = input.required<MealPlanEntryResponse>();

  protected readonly model = signal<QuickMacrosFormModel>({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 });

  protected readonly macrosForm = form(this.model, schemaPath => {
    applyZodSchema(schemaPath, createQuickMacrosFormSchema());
  });

  protected readonly kcalField: FieldTree<number | null> = this.macrosForm.kcal;
  protected readonly proteinField: FieldTree<number | null> = this.macrosForm.proteinG;
  protected readonly carbsField: FieldTree<number | null> = this.macrosForm.carbsG;
  protected readonly fatField: FieldTree<number | null> = this.macrosForm.fatG;

  /** Merged per-field errors, shown only once a field is invalid and touched/dirty. */
  protected readonly fieldErrors = computed(() => [
    ...errorsWhenDirtyOrTouched(this.macrosForm.kcal()),
    ...errorsWhenDirtyOrTouched(this.macrosForm.proteinG()),
    ...errorsWhenDirtyOrTouched(this.macrosForm.carbsG()),
    ...errorsWhenDirtyOrTouched(this.macrosForm.fatG()),
  ]);

  readonly #dialogRef = inject<ZenDialogRef<void>>(ZEN_DIALOG_REF);
  readonly #mealPlanStore = inject(MealPlanStore);

  constructor() {
    /**
     * The `entry` input lands via `options.inputs` after the constructor, so the seed
     * runs in an effect (lifecycle hooks are banned by lint). It must only track the
     * input — reading the model back would re-seed over the user's edits.
     */
    effect(() => {
      const entry = this.entry();
      untracked(() => this.model.set(entryToQuickMacrosModel(entry)));
    });
  }

  protected onSubmit(): void {
    void submit(this.macrosForm, () => {
      this.#mealPlanStore.updateQuickMacros(this.entry().id, quickMacrosModelToMacros(this.model()), () => {
        this.#dialogRef.close();
      });
      return Promise.resolve(undefined);
    });
  }

  protected close(): void {
    this.#dialogRef.close();
  }
}
