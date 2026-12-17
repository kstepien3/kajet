import { resolvePiecesPerPortion, roundTo } from './internal.js';
import type { DailyMacroEntry, EatUnit, MacroTotals, UnitConversionTable } from './types.js';

/** Meal-plan math: direct Eat Unit stepping, unit conversion, and daily macro totals. */

/** Returns the direct stepper step for an `eatUnit`: `0.5` portion, `1` piece, `50` g/ml. */
export function getDirectEatStep(eatUnit: EatUnit): number {
  switch (eatUnit) {
    case 'portion':
      return 0.5;

    case 'piece':
      return 1;

    case 'g':
    case 'ml':
      return 50;
  }
}

function eatAmountToPortions(amount: number, unit: EatUnit, conversions: UnitConversionTable): number | null {
  switch (unit) {
    case 'portion':
      return amount;

    case 'piece': {
      const piecesPerPortion = resolvePiecesPerPortion(conversions);
      return piecesPerPortion ? amount / piecesPerPortion : null;
    }

    case 'g':
      return conversions.gramsPerPortion && conversions.gramsPerPortion > 0
        ? amount / conversions.gramsPerPortion
        : null;

    case 'ml':
      return conversions.mlPerPortion && conversions.mlPerPortion > 0 ? amount / conversions.mlPerPortion : null;
  }
}

function portionsToEatAmount(portions: number, unit: EatUnit, conversions: UnitConversionTable): number | null {
  switch (unit) {
    case 'portion':
      return portions;

    case 'piece': {
      const piecesPerPortion = resolvePiecesPerPortion(conversions);
      return piecesPerPortion ? portions * piecesPerPortion : null;
    }

    case 'g':
      return conversions.gramsPerPortion && conversions.gramsPerPortion > 0
        ? portions * conversions.gramsPerPortion
        : null;

    case 'ml':
      return conversions.mlPerPortion && conversions.mlPerPortion > 0 ? portions * conversions.mlPerPortion : null;
  }
}

/**
 * Converts an `eatPortions`-style amount between Eat Units through recipe portions
 * using `UnitConversions`, rounded to 2 decimals. Returns `null` when the conversion
 * metadata for either unit is missing, so switching `eatUnit` never yields NaN or 0.
 */
export function convertEatAmount(
  amount: number,
  fromUnit: EatUnit,
  toUnit: EatUnit,
  conversions: UnitConversionTable
): number | null {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError('amount must be a non-negative finite number');
  }
  if (fromUnit === toUnit) return amount;

  const portions = eatAmountToPortions(amount, fromUnit, conversions);
  if (portions === null) return null;

  const converted = portionsToEatAmount(portions, toUnit, conversions);
  return converted === null ? null : roundTo(converted, 2);
}

/**
 * Sums personal macro contributions across a day's Meal Plan Entries.
 * Entries flagged `eatingOut` and entries without macros (e.g. recipes with
 * `cachedPerPortionMacros === null` or deleted-recipe history rows) contribute
 * zero, and non-finite values are treated as zero, so daily totals never become NaN.
 */
export function calculateDailyMacros(entries: readonly DailyMacroEntry[]): MacroTotals {
  let kcal = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;

  for (const entry of entries) {
    if (entry.eatingOut || !entry.macros) continue;
    kcal += Number.isFinite(entry.macros.kcal) ? entry.macros.kcal : 0;
    proteinG += Number.isFinite(entry.macros.proteinG) ? entry.macros.proteinG : 0;
    carbsG += Number.isFinite(entry.macros.carbsG) ? entry.macros.carbsG : 0;
    fatG += Number.isFinite(entry.macros.fatG) ? entry.macros.fatG : 0;
  }

  return {
    kcal: Math.round(kcal),
    proteinG: roundTo(proteinG, 1),
    carbsG: roundTo(carbsG, 1),
    fatG: roundTo(fatG, 1),
  };
}
