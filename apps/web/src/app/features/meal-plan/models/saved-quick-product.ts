import { marker } from '@jsverse/transloco-keys-manager/marker';

import { calculateMacrosFromPer100 } from '@kajet/nutrition-engine';
import type { MacroProfile, ProductResponse } from '@kajet/shared-contracts';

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

/**
 * Resolves the macros snapshotted when a saved personal Product is 1-tap logged.
 * Per-serving products (`pcs` with `gramsPerPiece`) scale from per-100g values via
 * `@kajet/nutrition-engine`; `gramsPerPiece === 100` (from `saveQuickAsProduct`)
 * returns `macrosPer100g` unchanged. Gram-based products stay at their per-100g basis.
 */
export function quickProductServingMacros(product: ProductResponse): MacroProfile {
  if (!isPerServingProduct(product) || product.gramsPerPiece === null || product.gramsPerPiece === 100) {
    return product.macrosPer100g;
  }
  return calculateMacrosFromPer100(product.macrosPer100g, product.gramsPerPiece);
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
