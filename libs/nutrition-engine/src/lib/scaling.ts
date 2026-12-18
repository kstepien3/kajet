import { resolvePiecesPerPortion, roundTo } from './internal.js';
import { extractMentionedIngredientIds, sumMentionedQuantities } from './step-mentions.js';
import type {
  AggregatedShoppingItem,
  EatUnit,
  EatUnitLabels,
  IngredientUnit,
  MacroCalculableIngredient,
  MacroTotals,
  PlannedShoppingSource,
  ScalableIngredient,
  ScaledIngredient,
  StepIngredientScope,
  UnitConversionTable,
} from './types.js';

/** Rounds a portion count to the nearest 0.5 step, clamping at a minimum of 0.5. */
export function roundToHalfStep(value: number): number {
  if (!Number.isFinite(value)) throw new RangeError('Portions must be a finite number');
  return Math.max(0.5, Math.round(value * 2) / 2);
}

/** Scales recipe ingredients for Cooking Mode or Shopping List generation. */
export function scaleIngredientsForCookPortions(
  ingredients: readonly ScalableIngredient[],
  baseServings: number,
  cookPortions: number
): ScaledIngredient[] {
  if (!Number.isFinite(baseServings) || baseServings <= 0) throw new RangeError('baseServings must be positive');
  if (!Number.isFinite(cookPortions) || cookPortions <= 0) throw new RangeError('cookPortions must be positive');

  const ratio = cookPortions / baseServings;
  return ingredients.map(ingredient => ({
    ...ingredient,
    scaledQuantity: roundTo(ingredient.quantity * ratio, 2),
  }));
}

/**
 * Scales only the ingredients a single Micro-Step needs for Cooking Mode.
 *
 * Unites `step.ingredientIds` with inline `@` mentions from `step.stepText`,
 * summing step-specific `@{ing:id|qty}` amounts per ingredient when present and
 * falling back to the full scaled recipe quantity when the ingredient is
 * selected only via `ingredientIds` or a quantity-less mention. Stale IDs that
 * no longer resolve to a recipe ingredient are ignored.
 */
export function scaleStepIngredients(
  step: StepIngredientScope,
  ingredients: readonly ScalableIngredient[],
  baseServings: number,
  cookPortions: number
): ScaledIngredient[] {
  if (!Number.isFinite(baseServings) || baseServings <= 0) throw new RangeError('baseServings must be positive');
  if (!Number.isFinite(cookPortions) || cookPortions <= 0) throw new RangeError('cookPortions must be positive');

  const mentionQuantities = sumMentionedQuantities(step.stepText);
  const scopedIds: string[] = [];
  const seen = new Set<string>();
  for (const id of [...step.ingredientIds, ...extractMentionedIngredientIds(step.stepText)]) {
    if (!seen.has(id)) {
      seen.add(id);
      scopedIds.push(id);
    }
  }

  const byId = new Map(ingredients.map(ingredient => [ingredient.id, ingredient]));
  const ratio = cookPortions / baseServings;

  return scopedIds.flatMap(id => {
    const ingredient = byId.get(id);
    if (!ingredient) return [];
    const stepQuantity = mentionQuantities.get(id);
    const baseQuantity = stepQuantity !== undefined && stepQuantity > 0 ? stepQuantity : ingredient.quantity;
    return [{ ...ingredient, scaledQuantity: roundTo(baseQuantity * ratio, 2) }];
  });
}

/**
 * Resolves a user's personal Eat Portions (`portion` | `piece` | `g` | `ml`)
 * into a multiplier relative to one base recipe portion.
 */
export function resolveEatPortionMultiplier(
  eatAmount: number,
  eatUnit: EatUnit,
  conversions: UnitConversionTable
): number {
  if (!Number.isFinite(eatAmount) || eatAmount <= 0) throw new RangeError('eatAmount must be positive');

  switch (eatUnit) {
    case 'portion':
      return eatAmount;

    case 'piece': {
      const piecesPerPortion = resolvePiecesPerPortion(conversions);
      if (piecesPerPortion) {
        return eatAmount / piecesPerPortion;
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
export function calculateMacrosFromPer100(per100: MacroTotals, amountGramsOrMl: number): MacroTotals {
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

/**
 * Derives per-100g macros from per-portion macros: `perPortionMacros` scaled by
 * `100 / gramsPerPortion` — the single derivation shared by the API response mapper,
 * the Compound Meal card, the meal-plan store, and the builder prefill (issue #53).
 * Returns `null` when not derivable (per-portion macros or a positive
 * `gramsPerPortion` missing), so callers can apply their own fallback policy.
 */
export function macrosPer100gFromPortion(
  perPortionMacros: MacroTotals | null | undefined,
  gramsPerPortion: number | null | undefined
): MacroTotals | null {
  if (!perPortionMacros) return null;
  if (!gramsPerPortion || gramsPerPortion <= 0) return null;

  const factor = 100 / gramsPerPortion;
  return {
    kcal: perPortionMacros.kcal * factor,
    proteinG: perPortionMacros.proteinG * factor,
    carbsG: perPortionMacros.carbsG * factor,
    fatG: perPortionMacros.fatG * factor,
  };
}

/** Scales per-portion recipe macros using the member's Eat Portions and unit. */
export function calculateRecipeMealMacros(
  perPortion: MacroTotals,
  eatAmount: number,
  eatUnit: EatUnit,
  conversions: UnitConversionTable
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
    { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 }
  );

  return {
    kcal: Math.round(totals.kcal),
    proteinG: roundTo(totals.proteinG, 1),
    carbsG: roundTo(totals.carbsG, 1),
    fatG: roundTo(totals.fatG, 1),
  };
}

const UNIT_TO_GRAMS_OR_ML: Partial<Record<IngredientUnit, number>> = {
  g: 1,
  ml: 1,
  tbsp: 15,
  tsp: 5,
  pinch: 0.5,
};

function resolveIngredientGramsOrMl(ingredient: MacroCalculableIngredient): number | null {
  if (!Number.isFinite(ingredient.quantity) || ingredient.quantity < 0) {
    throw new RangeError('Ingredient quantity must be non-negative');
  }
  if (ingredient.unit === 'pcs') {
    if (!ingredient.gramsPerPiece || ingredient.gramsPerPiece <= 0) return null;
    return ingredient.quantity * ingredient.gramsPerPiece;
  }
  const factor = UNIT_TO_GRAMS_OR_ML[ingredient.unit];
  return factor !== undefined ? ingredient.quantity * factor : null;
}

/**
 * Estimates per-portion macros for a recipe from its ingredients' `macrosPer100` data.
 * Uses culinary gram/ml approximations for `tbsp` (15), `tsp` (5), and `pinch` (0.5).
 * Returns `null` when required macro data or piece weights are incomplete.
 */
export function calculateRecipePerPortionMacros(
  ingredients: readonly MacroCalculableIngredient[],
  baseServings: number
): MacroTotals | null {
  if (!Number.isFinite(baseServings) || baseServings <= 0) {
    throw new RangeError('baseServings must be positive');
  }
  if (ingredients.length === 0) return null;

  let totalKcal = 0;
  let totalProtein = 0;
  let totalCarbs = 0;
  let totalFat = 0;
  let includedCount = 0;

  for (const ingredient of ingredients) {
    if (!ingredient.macrosPer100) {
      if (ingredient.unit === 'pinch') continue;
      return null;
    }

    const gramsOrMl = resolveIngredientGramsOrMl(ingredient);
    if (gramsOrMl === null) return null;

    const factor = gramsOrMl / 100;
    totalKcal += ingredient.macrosPer100.kcal * factor;
    totalProtein += ingredient.macrosPer100.proteinG * factor;
    totalCarbs += ingredient.macrosPer100.carbsG * factor;
    totalFat += ingredient.macrosPer100.fatG * factor;
    includedCount += 1;
  }

  if (includedCount === 0) return null;

  return {
    kcal: Math.round(totalKcal / baseServings),
    proteinG: roundTo(totalProtein / baseServings, 1),
    carbsG: roundTo(totalCarbs / baseServings, 1),
    fatG: roundTo(totalFat / baseServings, 1),
  };
}

const DEFAULT_EAT_UNIT_LABELS: Record<EatUnit, string> = {
  portion: 'por.',
  piece: 'pcs',
  g: 'g',
  ml: 'ml',
};

/**
 * Formats a portion count (`eatPortions`) into the requested display `eatUnit` using `conversions`.
 * Falls back to `por.` (or `unitLabels.portion`) if conversion metadata for the requested unit is missing.
 */
export function formatConvertedEatAmount(
  eatPortions: number,
  eatUnit: EatUnit,
  conversions: UnitConversionTable,
  unitLabels?: EatUnitLabels
): string {
  if (!Number.isFinite(eatPortions) || eatPortions < 0) {
    throw new RangeError('eatPortions must be a non-negative finite number');
  }

  const portionLabel = unitLabels?.portion ?? DEFAULT_EAT_UNIT_LABELS.portion;
  const fallback = `${roundTo(eatPortions, 1)} ${portionLabel}`;

  switch (eatUnit) {
    case 'portion':
      return fallback;

    case 'piece': {
      const piecesPerPortion = resolvePiecesPerPortion(conversions);
      if (!piecesPerPortion) return fallback;
      const pieceLabel = unitLabels?.piece ?? DEFAULT_EAT_UNIT_LABELS.piece;
      return `${roundTo(eatPortions * piecesPerPortion, 1)} ${pieceLabel}`;
    }

    case 'g': {
      if (!conversions.gramsPerPortion || conversions.gramsPerPortion <= 0) return fallback;
      const gLabel = unitLabels?.g ?? DEFAULT_EAT_UNIT_LABELS.g;
      return `${roundTo(eatPortions * conversions.gramsPerPortion, 1)} ${gLabel}`;
    }

    case 'ml': {
      if (!conversions.mlPerPortion || conversions.mlPerPortion <= 0) return fallback;
      const mlLabel = unitLabels?.ml ?? DEFAULT_EAT_UNIT_LABELS.ml;
      return `${roundTo(eatPortions * conversions.mlPerPortion, 1)} ${mlLabel}`;
    }
  }
}

/**
 * Returns the stepper delta in portion-space for a given `eatUnit`
 * (`0.5` for portions, `1` piece, or `50 g/ml` converted to portions).
 */
export function getEatStepIncrement(eatUnit: EatUnit, conversions: UnitConversionTable): number {
  switch (eatUnit) {
    case 'portion':
      return 0.5;

    case 'piece': {
      const piecesPerPortion = resolvePiecesPerPortion(conversions);
      return piecesPerPortion ? roundTo(1 / piecesPerPortion, 6) : 0.5;
    }

    case 'g':
      return conversions.gramsPerPortion && conversions.gramsPerPortion > 0
        ? roundTo(50 / conversions.gramsPerPortion, 6)
        : 0.5;

    case 'ml':
      return conversions.mlPerPortion && conversions.mlPerPortion > 0 ? roundTo(50 / conversions.mlPerPortion, 6) : 0.5;
  }
}

/** Groups Shopping List items by product id when known, otherwise by trimmed lowercased name, plus unit. */
function shoppingItemKey(item: ScaledIngredient): string {
  const identity = item.productId ? `product:${item.productId}` : `name:${item.name.trim().toLowerCase()}`;
  return `${identity}|${item.unit}`;
}

/**
 * Merges one scaled ingredient into the aggregation map: an existing entry gains
 * quantity and the contributing member, a new entry starts fresh.
 */
function mergeScaledItem(map: Map<string, AggregatedShoppingItem>, memberId: string, item: ScaledIngredient): void {
  const key = shoppingItemKey(item);
  const existing = map.get(key);

  if (existing) {
    existing.quantity = roundTo(existing.quantity + item.scaledQuantity, 2);
    if (!existing.memberIds.includes(memberId)) existing.memberIds.push(memberId);
    return;
  }

  map.set(key, {
    key,
    productId: item.productId,
    name: item.name.trim(),
    quantity: item.scaledQuantity,
    unit: item.unit,
    aisle: item.aisle,
    memberIds: [memberId],
  });
}

/**
 * Aggregates ingredients across household meal plan entries for Shopping List generation.
 * Skips entries marked `eatingOut` and tracks contributing `memberIds` per item.
 */
export function aggregateShoppingIngredients(sources: readonly PlannedShoppingSource[]): AggregatedShoppingItem[] {
  const map = new Map<string, AggregatedShoppingItem>();

  for (const source of sources) {
    if (source.eatingOut) continue;

    const scaled = scaleIngredientsForCookPortions(source.ingredients, source.baseServings, source.cookPortions);

    for (const item of scaled) {
      mergeScaledItem(map, source.memberId, item);
    }
  }

  return Array.from(map.values());
}
