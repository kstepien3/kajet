import { Component, effect, input, output, signal, untracked } from '@angular/core';
import { type FieldTree, form, FormField, FormRoot, submit } from '@angular/forms/signals';
import { TranslocoPipe } from '@jsverse/transloco';

import { AISLE_LABEL_KEYS, INGREDIENT_UNITS, SUPERMARKET_AISLES, UNIT_LABEL_KEYS } from '@/features/recipes';
import type { IngredientUnit, ShoppingListItem, SupermarketAisle } from '@kajet/shared-contracts';
import { applyZodSchema } from '@shared/forms';
import { ZenButton } from '@ui/button';
import { ZenInput } from '@ui/input';
import { ZenSelect } from '@ui/select';

import {
  createManualItemFormSchema,
  type ManualItemFormModel,
  manualItemModelFromItem,
} from '../../models/manual-item.form';

/**
 * Manual Shopping List item form shared by the page's Add action and the inline edit of a
 * manual row: `CreateManualShoppingItemSchema` fields (minus `anchorDate`) through Signal
 * Forms. Emits the validated model; the parent owns the store mutation.
 */
@Component({
  selector: 'app-manual-item-form',
  imports: [TranslocoPipe, FormRoot, FormField, ZenButton, ZenInput, ZenSelect],
  templateUrl: './manual-item-form.html',
  styleUrl: './manual-item-form.scss',
})
export class ManualItemForm {
  /** When provided, the form runs in edit mode seeded from the manual item. */
  readonly item = input<ShoppingListItem | null>(null);
  readonly showCancel = input(false);

  readonly submitted = output<ManualItemFormModel>();
  readonly cancelled = output<void>();

  protected readonly model = signal<ManualItemFormModel>({
    name: '',
    quantity: 1,
    unit: 'pcs',
    aisle: 'other',
  });

  protected readonly manualItemForm = form(this.model, schemaPath => {
    applyZodSchema(schemaPath, createManualItemFormSchema());
  });

  protected readonly nameField: FieldTree<string> = this.manualItemForm.name;
  protected readonly quantityField: FieldTree<number> = this.manualItemForm.quantity;
  protected readonly unitField: FieldTree<IngredientUnit> = this.manualItemForm.unit;
  protected readonly aisleField: FieldTree<SupermarketAisle> = this.manualItemForm.aisle;

  protected readonly ingredientUnits = INGREDIENT_UNITS;
  protected readonly supermarketAisles = SUPERMARKET_AISLES;
  protected readonly unitLabelKeys = UNIT_LABEL_KEYS;
  protected readonly aisleLabelKeys = AISLE_LABEL_KEYS;

  constructor() {
    /** The `item` input lands after the constructor, so the edit seed runs in an effect. */
    effect(() => {
      const item = this.item();
      if (item) untracked(() => this.model.set(manualItemModelFromItem(item)));
    });
  }

  /** Restores the default empty values; used after a successful add. */
  reset(): void {
    this.model.set({ name: '', quantity: 1, unit: 'pcs', aisle: 'other' });
  }

  protected onSubmit(): void {
    void submit(this.manualItemForm, () => {
      this.submitted.emit({ ...this.model() });
      return Promise.resolve(undefined);
    });
  }

  protected onCancel(): void {
    this.cancelled.emit();
  }
}
