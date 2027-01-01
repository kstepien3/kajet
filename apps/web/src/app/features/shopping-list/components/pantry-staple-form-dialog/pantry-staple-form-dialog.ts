import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { type FieldTree, form, FormField, FormRoot, submit } from '@angular/forms/signals';
import { TranslocoPipe } from '@jsverse/transloco';

import { AISLE_LABEL_KEYS, INGREDIENT_UNITS, SUPERMARKET_AISLES, UNIT_LABEL_KEYS } from '@/features/recipes';
import type { IngredientUnit, PantryStaple, SupermarketAisle } from '@kajet/shared-contracts';
import { applyZodSchema, errorsWhenDirtyOrTouched } from '@shared/forms';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_REF, type ZenDialogRef } from '@ui/dialog';
import { ZenInput } from '@ui/input';
import { ZenSelect } from '@ui/select';

import { createPantryStapleFormSchema, pantryStapleModelFromStaple } from '../../models/pantry-staple.form';
import { ShoppingListStore } from '../../store/shopping-list.store';
import type { PantryStapleFields } from '../../store/shopping-list.store.types';

/**
 * Add / Edit Pantry Staple dialog: the four staple fields (name, aisle, default re-add
 * quantity and unit) validated by `createPantryStapleFormSchema` through Signal Forms, then
 * persisted with a store `createStaple` or `updateStaple`. `staple === null` means add mode.
 */
@Component({
  selector: 'app-pantry-staple-form-dialog',
  imports: [TranslocoPipe, FormRoot, FormField, ZenAlert, ZenButton, ZenInput, ZenSelect],
  templateUrl: './pantry-staple-form-dialog.html',
  styleUrl: './pantry-staple-form-dialog.scss',
})
export class PantryStapleFormDialog {
  /** The staple being edited, or `null` when the dialog adds a new staple. */
  readonly staple = input<PantryStaple | null>(null);

  protected readonly model = signal<PantryStapleFields>(this.#createEmpty());

  protected readonly isEditing = computed(() => this.staple() !== null);

  protected readonly stapleForm = form(this.model, schemaPath => {
    applyZodSchema(schemaPath, createPantryStapleFormSchema());
  });

  protected readonly nameField: FieldTree<string> = this.stapleForm.name;
  protected readonly aisleField: FieldTree<SupermarketAisle> = this.stapleForm.aisle;
  protected readonly quantityField: FieldTree<number> = this.stapleForm.defaultQuantity;
  protected readonly unitField: FieldTree<IngredientUnit> = this.stapleForm.defaultUnit;

  protected readonly ingredientUnits = INGREDIENT_UNITS;
  protected readonly supermarketAisles = SUPERMARKET_AISLES;
  protected readonly unitLabelKeys = UNIT_LABEL_KEYS;
  protected readonly aisleLabelKeys = AISLE_LABEL_KEYS;

  /** Merged per-field errors, shown only once a field is invalid and touched/dirty. */
  protected readonly fieldErrors = computed(() => [
    ...errorsWhenDirtyOrTouched(this.stapleForm.name()),
    ...errorsWhenDirtyOrTouched(this.stapleForm.aisle()),
    ...errorsWhenDirtyOrTouched(this.stapleForm.defaultQuantity()),
    ...errorsWhenDirtyOrTouched(this.stapleForm.defaultUnit()),
  ]);

  readonly #dialogRef = inject<ZenDialogRef<void>>(ZEN_DIALOG_REF);
  readonly #store = inject(ShoppingListStore);

  constructor() {
    // The `staple` input lands via `options.inputs` after the constructor, so seeding runs in
    // an effect (lifecycle hooks are banned by lint). It must only track the input.
    effect(() => {
      const staple = this.staple();
      untracked(() => this.model.set(staple ? pantryStapleModelFromStaple(staple) : this.#createEmpty()));
    });
  }

  protected onSubmit(): void {
    void submit(this.stapleForm, () => {
      const fields = this.model();
      const editing = this.staple();
      const done = (): void => this.#dialogRef.close();
      if (editing) {
        this.#store.updateStaple({ id: editing.id, ...fields, onSuccess: done });
      } else {
        this.#store.createStaple({ ...fields, onSuccess: done });
      }
      return Promise.resolve(undefined);
    });
  }

  protected close(): void {
    this.#dialogRef.close();
  }

  #createEmpty(): PantryStapleFields {
    return { name: '', aisle: 'spices', defaultQuantity: 1, defaultUnit: 'pcs' };
  }
}
