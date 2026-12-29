import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { type FieldTree, form, FormField, FormRoot, submit } from '@angular/forms/signals';
import { TranslocoPipe } from '@jsverse/transloco';

import type { MealSlot, ProductResponse } from '@kajet/shared-contracts';
import { MealSlotSchema } from '@kajet/shared-contracts';
import { createMeasureFormatter, injectActiveLocale, MEAL_SLOT_OPTIONS } from '@shared/components';
import { applyZodSchema } from '@shared/forms';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { SearchIcon, ZapIcon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenSelect } from '@ui/select';
import { ZenSwitch } from '@ui/switch';

import {
  createQuickKcalFormSchema,
  type QuickKcalFormModel,
  quickMacrosModelToMacros,
} from '../../models/quick-kcal.form';
import { quickProductServingMacros, toQuickProductRow } from '../../models/saved-quick-product';
import { ProductsApiService } from '../../services/products-api.service';
import { MealPlanStore } from '../../store/meal-plan.store';

/**
 * The Quick Kcal tab of the Add-Meal dialog (Macro Mode only): a manual `kcal/P/C/F`
 * entry form validated by `createQuickKcalFormSchema` through Signal Forms, optionally
 * saved as a reusable personal Product, plus the searchable saved-products list for
 * one-tap logging (per-serving `pcs` products as `X kcal / serving · 1 pcs`, gram-based
 * products as `X kcal / 100 g`).
 */
@Component({
  selector: 'app-quick-kcal-section',
  imports: [TranslocoPipe, FormRoot, FormField, ZenButton, ZenIcon, ZenInput, ZenSelect, ZenSwitch],
  templateUrl: './quick-kcal-section.html',
  styleUrl: './quick-kcal-section.scss',
})
export class QuickKcalSection {
  readonly planDate = input.required<string>();
  readonly slot = input.required<MealSlot>();
  readonly done = output<void>();

  protected readonly model = signal<QuickKcalFormModel>({
    name: '',
    kcal: null,
    proteinG: null,
    carbsG: null,
    fatG: null,
    slot: 'snack_other',
    saveQuickAsProduct: true,
  });

  protected readonly quickForm = form(this.model, schemaPath => {
    applyZodSchema(schemaPath, createQuickKcalFormSchema());
  });

  protected readonly nameField: FieldTree<string> = this.quickForm.name;
  protected readonly kcalField: FieldTree<number | null> = this.quickForm.kcal;
  protected readonly proteinField: FieldTree<number | null> = this.quickForm.proteinG;
  protected readonly carbsField: FieldTree<number | null> = this.quickForm.carbsG;
  protected readonly fatField: FieldTree<number | null> = this.quickForm.fatG;
  protected readonly saveField: FieldTree<boolean> = this.quickForm.saveQuickAsProduct;

  protected readonly products = signal<readonly ProductResponse[]>([]);
  protected readonly isLoadingProducts = signal(true);

  protected readonly searchIcon = SearchIcon;
  protected readonly zapIcon = ZapIcon;
  protected readonly mealSlotOptions = MEAL_SLOT_OPTIONS;

  protected readonly locale = injectActiveLocale();
  protected readonly fmt = computed(() => createMeasureFormatter(this.locale()));

  /** Rows with pre-formatted kcal, accurate serving vs 100 g unit label, and snapshotted macros. */
  protected readonly productRows = computed(() =>
    this.products().map(product => toQuickProductRow(product, this.fmt()))
  );

  readonly #mealPlanStore = inject(MealPlanStore);
  readonly #productsApi = inject(ProductsApiService);
  readonly #destroyRef = inject(DestroyRef);

  constructor() {
    this.#loadProducts();

    /**
     * The `slot` input lands via `options.inputs` after the constructor, so the seed
     * runs in an effect (lifecycle hooks are banned by lint). It only tracks the input;
     * later user edits of the slot select live in the model, not here.
     */
    effect(() => {
      const slot = this.slot();
      if (!slot) return;
      untracked(() => this.model.update(current => ({ ...current, slot })));
    });
  }

  protected onSearchChange(value: string | number | null): void {
    const search = typeof value === 'string' ? value.trim() : '';
    this.#loadProducts(search.length > 0 ? search : undefined);
  }

  protected onSlotChange(value: string | number): void {
    const parsed = MealSlotSchema.safeParse(String(value));
    if (!parsed.success) return;
    this.model.update(current => ({ ...current, slot: parsed.data }));
  }

  /** One-tap logging: a quick entry carrying the product's snapshotted macros and name. */
  protected logProduct(product: ProductResponse): void {
    this.#mealPlanStore.addQuickMeal({
      planDate: this.planDate(),
      slot: this.model().slot,
      quickMacros: quickProductServingMacros(product),
      customLabel: product.name,
      onSuccess: () => this.done.emit(),
    });
  }

  protected onSubmit(): void {
    void submit(this.quickForm, () => {
      const current = this.model();
      this.#mealPlanStore.addQuickMeal({
        planDate: this.planDate(),
        slot: current.slot,
        quickMacros: quickMacrosModelToMacros(current),
        customLabel: current.name.trim(),
        saveQuickAsProduct: current.saveQuickAsProduct,
        onSuccess: () => this.done.emit(),
      });
      return Promise.resolve(undefined);
    });
  }

  #loadProducts(search?: string): void {
    this.#productsApi
      .list(search)
      .pipe(takeUntilDestroyed(this.#destroyRef))
      .subscribe({
        next: products => {
          this.products.set(products);
          this.isLoadingProducts.set(false);
        },
        error: () => this.isLoadingProducts.set(false),
      });
  }
}
