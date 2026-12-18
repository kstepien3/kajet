import { resolvePiecesPerPortion, roundTo } from './internal.js';
import { calculateMacrosFromPer100, sumMacros } from './scaling.js';
import type {
  CompoundMealMacroComponent,
  DailyMacroEntry,
  EatUnit,
  MacroTotals,
  UnitConversionTable,
} from './types.js';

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

function resolveUnitFactor(unit: EatUnit, conversions: UnitConversionTable): number | null {
  switch (unit) {
    case 'portion':
      return 1;

    case 'piece':
      return resolvePiecesPerPortion(conversions);

    case 'g':
      return conversions.gramsPerPortion && conversions.gramsPerPortion > 0 ? conversions.gramsPerPortion : null;

    case 'ml':
      return conversions.mlPerPortion && conversions.mlPerPortion > 0 ? conversions.mlPerPortion : null;
  }
}

function eatAmountToPortions(amount: number, unit: EatUnit, conversions: UnitConversionTable): number | null {
  const factor = resolveUnitFactor(unit, conversions);
  return factor !== null ? amount / factor : null;
}

function portionsToEatAmount(portions: number, unit: EatUnit, conversions: UnitConversionTable): number | null {
  const factor = resolveUnitFactor(unit, conversions);
  return factor !== null ? portions * factor : null;
}

/**
 * Converts an `eatPortions`-style amount between Eat Units through recipe portions
 * using `UnitConversions`, snapped to the closest valid step of the target unit
 * (ADR-0003: `0.5` for `portion`, `1` for `piece`, `50` for `g`/`ml`) and floored
 * at one step so the result is never 0. Returns `null` when the conversion metadata
 * for either unit is missing, so switching `eatUnit` never yields NaN.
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
  if (converted === null) return null;

  const step = getDirectEatStep(toUnit);
  return Math.max(step, Math.round(converted / step) * step);
}

/**
 * Lists the Eat Units a recipe's `UnitConversions` actually defines, always starting
 * with `portion`: `piece` requires piece metadata, `g`/`ml` require their per-portion
 * metadata. Keeps Eat Unit `<select>`s and steppers on conversions the recipe can
 * really represent (ADR-0003).
 */
export function availableEatUnits(conversions: UnitConversionTable): readonly EatUnit[] {
  const units: EatUnit[] = ['portion'];

  const hasPieces =
    (conversions.piecesPerPortion !== undefined && conversions.piecesPerPortion > 0) ||
    (conversions.gramsPerPiece !== undefined &&
      conversions.gramsPerPiece > 0 &&
      conversions.gramsPerPortion !== undefined &&
      conversions.gramsPerPortion > 0);
  if (hasPieces) units.push('piece');
  if (conversions.gramsPerPortion !== undefined && conversions.gramsPerPortion > 0) units.push('g');
  if (conversions.mlPerPortion !== undefined && conversions.mlPerPortion > 0) units.push('ml');

  return units;
}

/**
 * Zeroes non-finite macro fields of a `MacroTotals`, so downstream sums never
 * become NaN. Returns `null` for absent macros.
 */
function finiteMacros(macros: MacroTotals | null | undefined): MacroTotals | null {
  if (!macros) return null;

  return {
    kcal: Number.isFinite(macros.kcal) ? macros.kcal : 0,
    proteinG: Number.isFinite(macros.proteinG) ? macros.proteinG : 0,
    carbsG: Number.isFinite(macros.carbsG) ? macros.carbsG : 0,
    fatG: Number.isFinite(macros.fatG) ? macros.fatG : 0,
  };
}

/**
 * Scales one component's macros to its eaten grams via `calculateMacrosFromPer100`,
 * zeroing non-finite macro fields first so the never-NaN contract of
 * `calculateCompoundMealMacros` holds.
 */
function scaleComponentMacros(macros: MacroTotals | null | undefined, eatGrams: number): MacroTotals | null {
  if (!Number.isFinite(eatGrams) || eatGrams < 0) return null;

  const safeMacros = finiteMacros(macros);
  if (!safeMacros) return null;

  return calculateMacrosFromPer100(safeMacros, eatGrams);
}

/**
 * Sums a Compound Meal's personal macros from each component's `eatGrams` and
 * `macrosPer100g`, completely independent of the entry's `cookPortions`.
 *
 * Components whose `macrosPer100g` is unresolved (absent or `null`, e.g. a
 * recipe-linked component without cached macros) and components with non-finite
 * or negative `eatGrams` contribute zero — the sum never becomes NaN and never
 * throws, mirroring `calculateDailyMacros`. Per-component rounding matches
 * `calculateMacrosFromPer100` (kcal to whole kcal, grams to 0.1 g), then the
 * sum is rounded like any `MacroTotals`.
 */
export function calculateCompoundMealMacros(components: readonly CompoundMealMacroComponent[]): MacroTotals {
  const contributions: MacroTotals[] = [];

  for (const component of components) {
    const macros = scaleComponentMacros(component.macrosPer100g, component.eatGrams);
    if (macros) contributions.push(macros);
  }

  return sumMacros(contributions);
}

/**
 * Resolves one entry's personal macros: compound entries without pre-computed
 * `macros` contribute their components summed via `calculateCompoundMealMacros`;
 * entries flagged `eatingOut` and entries without macros (e.g. recipes with
 * `cachedPerPortionMacros === null` or deleted-recipe history rows) resolve to
 * `null` and contribute zero.
 */
function resolveEntryMacros(entry: DailyMacroEntry): MacroTotals | null {
  if (entry.eatingOut) return null;

  const macros = entry.macros ?? (entry.components ? calculateCompoundMealMacros(entry.components) : null);
  return finiteMacros(macros);
}

/**
 * Sums personal macro contributions across a day's Meal Plan Entries, mirroring
 * the never-NaN contract of `resolveEntryMacros`: unresolved and non-finite
 * values are treated as zero, so daily totals never become NaN.
 */
export function calculateDailyMacros(entries: readonly DailyMacroEntry[]): MacroTotals {
  let kcal = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;

  for (const entry of entries) {
    const macros = resolveEntryMacros(entry);
    if (!macros) continue;

    kcal += macros.kcal;
    proteinG += macros.proteinG;
    carbsG += macros.carbsG;
    fatG += macros.fatG;
  }

  return {
    kcal: Math.round(kcal),
    proteinG: roundTo(proteinG, 1),
    carbsG: roundTo(carbsG, 1),
    fatG: roundTo(fatG, 1),
  };
}
