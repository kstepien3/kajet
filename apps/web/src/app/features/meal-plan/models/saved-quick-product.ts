import type { DestroyRef, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { MacroProfile, ProductResponse } from '@kajet/shared-contracts';

import type { ProductsApiService } from '../services/products-api.service';

export interface SavedQuickProductRow {
  readonly product: ProductResponse;
  readonly kcal: string;
  readonly unitLabelKey: string;
  readonly macros: MacroProfile;
}

const PER_SERVING_LABEL_KEY = marker('MEAL_PLAN.QUICK_PER_SERVING');
const PER_100G_LABEL_KEY = marker('MEAL_PLAN.QUICK_PER_100G');

function isPerServingProduct(product: ProductResponse): boolean {
  return product.defaultUnit === 'pcs' && product.gramsPerPiece !== null;
}

function roundMacro(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Resolves the macros snapshotted when a saved personal Product is 1-tap logged.
 * Per-serving products (`pcs` with `gramsPerPiece`) scale from per-100g values;
 * `gramsPerPiece === 100` (from `saveQuickAsProduct`) returns `macrosPer100g` unchanged.
 * Gram-based products stay at their per-100g basis.
 */
export function quickProductServingMacros(product: ProductResponse): MacroProfile {
  if (!isPerServingProduct(product) || product.gramsPerPiece === null || product.gramsPerPiece === 100) {
    return product.macrosPer100g;
  }
  const factor = product.gramsPerPiece / 100;
  return {
    kcal: roundMacro(product.macrosPer100g.kcal * factor),
    proteinG: roundMacro(product.macrosPer100g.proteinG * factor),
    carbsG: roundMacro(product.macrosPer100g.carbsG * factor),
    fatG: roundMacro(product.macrosPer100g.fatG * factor),
  };
}

/** Pre-formats one saved personal Product row with an accurate serving vs 100 g unit label. */
export function toQuickProductRow(product: ProductResponse, format: (value: number) => string): SavedQuickProductRow {
  const macros = quickProductServingMacros(product);
  return {
    product,
    kcal: format(macros.kcal),
    unitLabelKey: isPerServingProduct(product) ? PER_SERVING_LABEL_KEY : PER_100G_LABEL_KEY,
    macros,
  };
}

export interface SavedQuickProductsState {
  readonly products: WritableSignal<readonly ProductResponse[]>;
  readonly isLoading: WritableSignal<boolean>;
}

/** Shared loader call for the Quick Kcal saved-products list and Profile's Saved Quick Products section. */
export function loadSavedQuickProducts(
  productsApi: ProductsApiService,
  destroyRef: DestroyRef,
  state: SavedQuickProductsState,
  search?: string
): void {
  productsApi
    .list(search)
    .pipe(takeUntilDestroyed(destroyRef))
    .subscribe({
      next: list => {
        state.products.set(list);
        state.isLoading.set(false);
      },
      error: () => state.isLoading.set(false),
    });
}
