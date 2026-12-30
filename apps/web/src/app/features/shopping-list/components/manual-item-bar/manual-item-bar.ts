import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { type FieldTree, form, FormField, FormRoot, submit } from '@angular/forms/signals';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { AISLE_LABEL_KEYS, INGREDIENT_UNITS, SUPERMARKET_AISLES, UNIT_LABEL_KEYS } from '@/features/recipes';
import type { IngredientUnit, ShoppingListItem, SupermarketAisle } from '@kajet/shared-contracts';
import { injectActiveLocale } from '@shared/components';
import { applyZodSchema } from '@shared/forms';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { CheckIcon, PencilIcon, PlusIcon, SlidersHorizontalIcon, XIcon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenSelect } from '@ui/select';

import {
  createManualItemFormSchema,
  type ManualItemFormModel,
  manualItemModelFromItem,
} from '../../models/manual-item.form';

/**
 * Docked quick-add / quick-edit bar for the Shopping List: a single name field plus quantity,
 * unit, and aisle controls (inline on desktop, behind a compact toggle on mobile) and a submit
 * button that flips to save mode when the store edits a manual item. Emits the validated model;
 * the parent owns the store mutation.
 */
@Component({
  selector: 'app-manual-item-bar',
  imports: [TranslocoPipe, FormRoot, FormField, ZenButton, ZenIcon, ZenInput, ZenSelect],
  templateUrl: './manual-item-bar.html',
  styleUrl: './manual-item-bar.scss',
})
export class ManualItemBar {
  /** When provided, the bar edits this manual item instead of adding a new one. */
  readonly item = input<ShoppingListItem | null>(null);

  readonly submitted = output<ManualItemFormModel>();
  readonly cancelled = output<void>();

  protected readonly model = signal<ManualItemFormModel>({
    name: '',
    quantity: 1,
    unit: 'pcs',
    aisle: 'other',
  });

  /** Mobile-only disclosure for the quantity/unit/aisle fields; edit mode opens it by default. */
  protected readonly optionsOpen = signal(false);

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

  protected readonly pencilIcon = PencilIcon;
  protected readonly checkIcon = CheckIcon;
  protected readonly plusIcon = PlusIcon;
  protected readonly slidersIcon = SlidersHorizontalIcon;
  protected readonly closeIcon = XIcon;

  protected readonly locale = injectActiveLocale();

  /** Summary on the mobile options toggle: the current quantity with its translated unit. */
  protected readonly optionsSummary = computed(() => {
    this.locale();
    const model = this.model();
    return `${model.quantity} ${this.#transloco.translate(UNIT_LABEL_KEYS[model.unit])}`;
  });

  /** Submit stays quiet until the name has content, mirroring the prototype's disabled CTA. */
  protected readonly canSubmit = computed(() => this.model().name.trim().length > 0);

  readonly #transloco = inject(TranslocoService);

  constructor() {
    /** The `item` input lands after the constructor, so the seed/clear runs in an effect. */
    effect(() => {
      const item = this.item();
      untracked(() => {
        if (item) {
          this.model.set(manualItemModelFromItem(item));
          this.optionsOpen.set(true);
        } else {
          this.model.set({ name: '', quantity: 1, unit: 'pcs', aisle: 'other' });
          this.optionsOpen.set(false);
        }
      });
    });
  }

  /** Restores the default empty values; used after a successful add. */
  reset(): void {
    this.model.set({ name: '', quantity: 1, unit: 'pcs', aisle: 'other' });
  }

  protected toggleOptions(): void {
    this.optionsOpen.update(value => !value);
  }

  protected onSubmit(): void {
    if (!this.canSubmit()) return;
    void submit(this.manualItemForm, () => {
      this.submitted.emit({ ...this.model() });
      return Promise.resolve(undefined);
    });
  }

  protected onCancel(): void {
    this.cancelled.emit();
  }
}
