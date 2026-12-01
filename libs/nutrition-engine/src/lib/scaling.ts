import type {
  AggregatedShoppingItem,
  EatUnit,
  MacroTotals,
  PlannedShoppingSource,
  ScalableIngredient,
  ScaledIngredient,
  UnitConversionTable,
} from './types.js';

function roundTo(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Rounds a portion count to the nearest 0.5 step (minimum 0.5 for positive inputs). */
export function roundToHalfStep(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError('Portions must be a positive finite number');
  }
  return Math.max(0.5, Math.round(value * 2) / 2);
}

/** Scales recipe ingredients for Cooking Mode or Shopping List generation. */
export function scaleIngredientsForCookPortions(
  ingredients: readonly ScalableIngredient[],
  baseServings: number,
  cookPortions: number,
): ScaledIngredient[] {
  if (!Number.isFinite(baseServings) || baseServings <= 0) {
    throw new RangeError('baseServings must be positive');
  }
  if (!Number.isFinite(cookPortions) || cookPortions <= 0) {
    throw new RangeError('cookPortions must be positive');
  }

  const ratio = cookPortions / baseServings;
  return ingredients.map((ingredient) => ({
    ...ingredient,
    scaledQuantity: roundTo(ingredient.quantity * ratio, 2),
  }));
}

/**
 * Resolves a user's personal Eat Portions (`portion` | `piece` | `g` | `ml`)
 * into a multiplier relative to one base recipe portion.
 */
export function resolveEatPortionMultiplier(
  eatAmount: number,
  eatUnit: EatUnit,
  conversions: UnitConversionTable,
): number {
  if (!Number.isFinite(eatAmount) || eatAmount <= 0) {
    throw new RangeError('eatAmount must be positive');
  }

  switch (eatUnit) {
    case 'portion':
      return eatAmount;

    case 'piece': {
      if (conversions.piecesPerPortion && conversions.piecesPerPortion > 0) {
        return eatAmount / conversions.piecesPerPortion;
      }
      if (
        conversions.gramsPerPiece &&
        conversions.gramsPerPiece > 0 &&
        conversions.gramsPerPortion &&
        conversions.gramsPerPortion > 0
      ) {
        return (eatAmount * conversions.gramsPerPiece) / conversions.gramsPerPortion;
      }
      throw new Error('Missing piece conversion metadata for recipe');
    }

    case 'g': {
      if (!conversions.gramsPerPortion || conversions.gramsPerPortion <= 0) {
        throw new Error('Missing gramsPerPortion conversion metadata');
      }
      return eatAmount / conversions.gramsPerPortion;
    }

    case 'ml': {
      if (!conversions.mlPerPortion || conversions.mlPerPortion <= 0) {
        throw new Error('Missing mlPerPortion conversion metadata');
      }
      return eatAmount / conversions.mlPerPortion;
    }
  }
}

/** Calculates macros for a given gram or ml quantity based on per-100g/100ml values. */
export function calculateMacrosFromPer100(
  per100: MacroTotals,
  amountGramsOrMl: number,
): MacroTotals {
  if (!Number.isFinite(amountGramsOrMl) || amountGramsOrMl < 0) {
    throw new RangeError('amountGramsOrMl must be non-negative');
  }
  const factor = amountGramsOrMl / 100;
  return {
    kcal: Math.round(per100.kcal * factor),
    proteinG: roundTo(per100.proteinG * factor, 1),
    carbsG: roundTo(per100.carbsG * factor, 1),
    fatG: roundTo(per100.fatG * factor, 1),
  };
}

/** Scales per-portion recipe macros using the member's Eat Portions and unit. */
export function calculateRecipeMealMacros(
  perPortion: MacroTotals,
  eatAmount: number,
  eatUnit: EatUnit,
  conversions: UnitConversionTable,
): MacroTotals {
  const multiplier = resolveEatPortionMultiplier(eatAmount, eatUnit, conversions);
  return {
    kcal: Math.round(perPortion.kcal * multiplier),
    proteinG: roundTo(perPortion.proteinG * multiplier, 1),
    carbsG: roundTo(perPortion.carbsG * multiplier, 1),
    fatG: roundTo(perPortion.fatG * multiplier, 1),
  };
}

/** Sums multiple MacroTotals records cleanly. */
export function sumMacros(entries: readonly MacroTotals[]): MacroTotals {
  const totals = entries.reduce<MacroTotals>(
    (acc, item) => ({
      kcal: acc.kcal + item.kcal,
      proteinG: acc.proteinG + item.proteinG,
      carbsG: acc.carbsG + item.carbsG,
      fatG: acc.fatG + item.fatG,
    }),
    { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  );

  return {
    kcal: Math.round(totals.kcal),
    proteinG: roundTo(totals.proteinG, 1),
    carbsG: roundTo(totals.carbsG, 1),
    fatG: roundTo(totals.fatG, 1),
  };
}

/**
 * Aggregates ingredients across household meal plan entries for Shopping List generation.
 * Skips entries marked `eatingOut` and tracks contributing `memberIds` per item.
 */
export function aggregateShoppingIngredients(
  sources: readonly PlannedShoppingSource[],
): AggregatedShoppingItem[] {
  const map = new Map<string, AggregatedShoppingItem>();

  for (const source of sources) {
    if (source.eatingOut) {
      continue;
    }

    const scaled = scaleIngredientsForCookPortions(
      source.ingredients,
      source.baseServings,
      source.cookPortions,
    );

    for (const item of scaled) {
      const identity = item.productId
        ? `product:${item.productId}`
        : `name:${item.name.trim().toLowerCase()}`;
      const key = `${identity}|${item.unit}`;

      const existing = map.get(key);
      if (existing) {
        existing.quantity = roundTo(existing.quantity + item.scaledQuantity, 2);
        if (!existing.memberIds.includes(source.memberId)) {
          existing.memberIds.push(source.memberId);
        }
      } else {
        map.set(key, {
          key,
          productId: item.productId,
          name: item.name.trim(),
          quantity: item.scaledQuantity,
          unit: item.unit,
          aisle: item.aisle,
          memberIds: [source.memberId],
        });
      }
    }
  }

  return Array.from(map.values());
}
