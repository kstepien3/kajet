import type { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';

import type { EatUnitLabels, UnitConversionTable } from '@kajet/nutrition-engine';
import { availableEatUnits } from '@kajet/nutrition-engine';
import type { EatUnit } from '@kajet/shared-contracts';

export interface EatUnitOption {
  readonly id: EatUnit;
  readonly labelKey: string;
}

const EAT_UNIT_LABEL_KEYS: Record<EatUnit, string> = {
  portion: marker('RECIPES.UNIT_PORTION'),
  piece: marker('RECIPES.UNIT_PIECE'),
  g: marker('RECIPES.UNIT_G'),
  ml: marker('RECIPES.UNIT_ML'),
};

export function eatUnitLabelKey(unit: EatUnit): string {
  return EAT_UNIT_LABEL_KEYS[unit];
}

export function translateEatUnitLabels(transloco: TranslocoService): EatUnitLabels {
  return {
    portion: transloco.translate(EAT_UNIT_LABEL_KEYS.portion),
    piece: transloco.translate(EAT_UNIT_LABEL_KEYS.piece),
    g: transloco.translate(EAT_UNIT_LABEL_KEYS.g),
    ml: transloco.translate(EAT_UNIT_LABEL_KEYS.ml),
  };
}

/**
 * The Eat Units a recipe defines conversions for, paired with their display label keys.
 * Shared by the recipe-detail portion picker and the meal-plan Dual-Portion cards so both
 * `<select>`s offer exactly the conversions the recipe can represent (ADR-0003).
 */
export function eatUnitOptions(conversions: UnitConversionTable): readonly EatUnitOption[] {
  return availableEatUnits(conversions).map(id => ({ id, labelKey: EAT_UNIT_LABEL_KEYS[id] }));
}
