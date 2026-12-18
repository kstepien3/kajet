export type EatUnit = 'portion' | 'piece' | 'g' | 'ml';

export type EatUnitLabels = Partial<Record<EatUnit, string>>;

export type IngredientUnit = 'g' | 'ml' | 'pcs' | 'tbsp' | 'tsp' | 'pinch';

export interface MacroTotals {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface UnitConversionTable {
  yieldLabel?: string;
  gramsPerPortion?: number;
  gramsPerPiece?: number;
  mlPerPortion?: number;
  piecesPerPortion?: number;
}

export interface MacroCalculableIngredient {
  quantity: number;
  unit: IngredientUnit;
  optional?: boolean;
  macrosPer100?: MacroTotals;
  gramsPerPiece?: number;
}

export interface ScalableIngredient {
  id: string;
  productId?: string;
  name: string;
  quantity: number;
  unit: IngredientUnit;
  aisle: string;
  optional?: boolean;
}

export interface ScaledIngredient extends ScalableIngredient {
  scaledQuantity: number;
}

/** The part of a Micro-Step deciding which recipe ingredients belong to that step. */
export interface StepIngredientScope {
  readonly ingredientIds: readonly string[];
  readonly stepText: string;
}

export interface PlannedShoppingSource {
  memberId: string;
  eatingOut: boolean;
  baseServings: number;
  cookPortions: number;
  ingredients: ScalableIngredient[];
}

export interface AggregatedShoppingItem {
  key: string;
  productId?: string;
  name: string;
  quantity: number;
  unit: IngredientUnit;
  aisle: string;
  memberIds: string[];
}

/**
 * One Compound Meal component's contribution to its entry's macro totals. Structurally
 * compatible with the contract's `CompoundMealComponent`, so mappers can pass components
 * through unchanged.
 */
export interface CompoundMealMacroComponent {
  /** Personal grams the Member eats for this component; never scaled by `cookPortions`. */
  eatGrams: number;
  /**
   * Per-100g macros when resolved (ad-hoc items and Product/Recipe components with
   * cached data). Absent or `null` for recipe-linked components whose macros are
   * unavailable — such components contribute zero to the sum.
   */
  macrosPer100g?: MacroTotals | null;
}

/** One Meal Plan Entry's contribution to a day's macro totals. */
export interface DailyMacroEntry {
  /**
   * Personal macros for the entry (recipe, compound, or quick), pre-computed by the
   * caller. `null` when macros are unavailable, e.g. a recipe without cached macros
   * or a deleted-recipe history row. Takes precedence over `components` when present.
   */
  macros?: MacroTotals | null;
  /**
   * Compound Meal components summed via `calculateCompoundMealMacros` when `macros`
   * is unavailable — independent of the entry's `cookPortions`.
   */
  components?: readonly CompoundMealMacroComponent[];
  /** Entries flagged `eatingOut` contribute zero. */
  eatingOut?: boolean;
}
