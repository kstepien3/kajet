import type { TranslocoService } from '@jsverse/transloco';

import { UNIT_LABEL_KEYS } from '@/features/recipes';
import type { ShoppingQuantityLabels } from '@kajet/nutrition-engine';

/** Translates every unit label; callers track the active locale signal around this call. */
export function buildUnitLabels(transloco: TranslocoService): ShoppingQuantityLabels {
  const labels: Record<string, string> = {};
  for (const [unit, key] of Object.entries(UNIT_LABEL_KEYS)) {
    labels[unit] = transloco.translate(key);
  }
  return labels;
}
