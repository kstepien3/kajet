import { computed, inject, type Signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

import { UNIT_LABEL_KEYS } from '@/features/recipes';
import type { ShoppingQuantityLabels } from '@kajet/nutrition-engine';
import { injectActiveLocale } from '@shared/components';

/** Localized unit labels for `formatShoppingQuantity`, recomputed on language change. */
export function injectUnitLabels(): Signal<ShoppingQuantityLabels> {
  const transloco = inject(TranslocoService);
  const locale = injectActiveLocale();
  return computed(() => {
    locale();
    const labels: Record<string, string> = {};
    for (const [unit, key] of Object.entries(UNIT_LABEL_KEYS)) {
      labels[unit] = transloco.translate(key);
    }
    return labels;
  });
}
