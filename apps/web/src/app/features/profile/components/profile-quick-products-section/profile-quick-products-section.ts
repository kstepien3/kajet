import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { ProductResponse } from '@kajet/shared-contracts';
import { createMeasureFormatter, injectActiveLocale } from '@shared/components';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { Trash2Icon, ZapIcon } from '@ui/icon/icons';
import { ZenToastService } from '@ui/toast';

import {
  MealPlanStore,
  ProductsApiService,
  quickProductServingMacros,
  todayLocalString,
  toQuickProductRow,
} from '@/features/meal-plan';

/**
 * Profile's saved personal Products list (Macro Mode only, Slice 4C): each row offers a
 * one-tap "+ Add today" quick log and a Remove action. Products were created by the
 * Quick Kcal form's "save for future" flag.
 */
@Component({
  selector: 'app-profile-quick-products-section',
  imports: [TranslocoPipe, ZenButton, ZenIcon],
  templateUrl: './profile-quick-products-section.html',
  styleUrl: './profile-quick-products-section.scss',
})
export class ProfileQuickProductsSection {
  protected readonly products = signal<readonly ProductResponse[]>([]);
  protected readonly isLoading = signal(true);

  protected readonly zapIcon = ZapIcon;
  protected readonly trashIcon = Trash2Icon;

  protected readonly locale = injectActiveLocale();
  protected readonly fmt = computed(() => createMeasureFormatter(this.locale()));

  /** Rows with pre-formatted kcal, accurate serving vs 100 g unit label, and snapshotted macros. */
  protected readonly productRows = computed(() =>
    this.products().map(product => toQuickProductRow(product, this.fmt()))
  );

  readonly #productsApi = inject(ProductsApiService);
  readonly #mealPlanStore = inject(MealPlanStore);
  readonly #transloco = inject(TranslocoService);
  readonly #toast = inject(ZenToastService);
  readonly #destroyRef = inject(DestroyRef);

  constructor() {
    this.#loadProducts();
  }

  /** One-tap logging to Today (Snack slot): a quick entry with the product's snapshotted macros. */
  protected addToToday(product: ProductResponse): void {
    this.#mealPlanStore.addQuickMeal({
      planDate: todayLocalString(),
      slot: 'snack_other',
      quickMacros: quickProductServingMacros(product),
      customLabel: product.name,
    });
  }

  protected removeProduct(product: ProductResponse): void {
    this.#productsApi
      .remove(product.id)
      .pipe(takeUntilDestroyed(this.#destroyRef))
      .subscribe({
        next: () => this.products.update(list => list.filter(item => item.id !== product.id)),
        error: () => this.#toast.error(this.#transloco.translate('ERRORS.PRODUCT_DELETE_FAILED')),
      });
  }

  #loadProducts(): void {
    this.#productsApi
      .list()
      .pipe(takeUntilDestroyed(this.#destroyRef))
      .subscribe({
        next: products => {
          this.products.set(products);
          this.isLoading.set(false);
        },
        error: () => this.isLoading.set(false),
      });
  }
}
