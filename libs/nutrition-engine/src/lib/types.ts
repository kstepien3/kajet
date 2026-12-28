export type EatUnit = 'portion' | 'piece' | 'g' | 'ml';

export type EatUnitLabels = Partial<Record<EatUnit, string>>;

export type IngredientUnit = 'g' | 'ml' | 'pcs' | 'tbsp' | 'tsp' | 'pinch';

export type MealSlot = 'breakfast' | 'lunch_dinner' | 'supper' | 'snack_other';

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

/** One Meal Plan Entry's recipe contribution to Shopping List aggregation. */
export interface PlannedShoppingSource {
  memberId: string;
  /** Meal label shown when expanding a merged item's sources. */
  label: string;
  eatingOut?: boolean;
  quick?: boolean;
  baseServings: number;
  cookPortions: number;
  ingredients: readonly ScalableIngredient[];
  planDate?: string;
  mealPlanEntryId?: string;
}

/** One Compound Meal component's contribution to Shopping List aggregation. */
export interface CompoundShoppingComponent {
  label: string;
  eatGrams: number;
  aisle?: string;
  productId?: string;
  recipeId?: string;
  /** Linked recipe's grams per portion; enables ingredient expansion when positive. */
  gramsPerPortion?: number;
  /** Linked recipe's base servings; enables ingredient expansion when positive. */
  baseServings?: number;
  /** Linked recipe's ingredients; the component falls back to grams when absent. */
  ingredients?: readonly ScalableIngredient[];
}

/** One Compound Meal entry's contribution to Shopping List aggregation. */
export interface CompoundShoppingSource {
  memberId: string;
  /** Meal label shown when expanding a merged item's sources. */
  label: string;
  eatingOut?: boolean;
  quick?: boolean;
  cookPortions: number;
  components: readonly CompoundShoppingComponent[];
  planDate?: string;
  mealPlanEntryId?: string;
}

export type ShoppingAggregationSource = PlannedShoppingSource | CompoundShoppingSource;

/** The Household Pantry Staple subset the aggregation matches contributions against. */
export interface PantryStapleForShopping {
  productId?: string | null;
  name: string;
}

/** A quantity after compatible-unit normalization (`tbsp`/`tsp`/`ml` -> `ml`). */
export interface NormalizedShoppingUnit {
  quantity: number;
  unit: IngredientUnit;
}

/** Display-only unit labels for `formatShoppingQuantity`, including the `kg`/`l` promotions. */
export type ShoppingQuantityLabels = Partial<Record<IngredientUnit | 'kg' | 'l', string>>;

/** One contribution's provenance inside a merged Shopping List item. */
export interface ShoppingItemSourceContribution {
  kind: 'recipe' | 'compound';
  label: string;
  quantity: number;
  unit: IngredientUnit;
  planDate?: string;
  mealPlanEntryId?: string;
}

export interface AggregatedShoppingItem {
  key: string;
  productId?: string;
  name: string;
  quantity: number;
  unit: IngredientUnit;
  aisle: string;
  memberIds: string[];
  sources: ShoppingItemSourceContribution[];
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

/** Recipe display fields shared by every Smart Suggestions output shape. */
export interface SuggestedRecipeDisplay {
  recipeId: string;
  title: string;
  imageUrl: string | null;
  totalTimeMinutes: number;
}

/** One owned Recipe as the suggestion engine sees it (`id` mirrors the Recipe row's primary key). */
export interface SuggestableRecipe {
  id: string;
  title: string;
  imageUrl: string | null;
  totalTimeMinutes: number;
  baseServings: number;
  defaultSlots: readonly MealSlot[];
  /** Cached per-portion macros; `null` when the recipe's macros are unavailable. */
  cachedPerPortionMacros: MacroTotals | null;
}

/** A recipe planned inside the 3-day variety window (`planDate - 3d .. planDate - 1d`). */
export interface RecentlyPlannedRecipe {
  recipeId: string;
  /** Days between that entry's planDate and the suggested planDate (1-3 inside the window). */
  daysAgo: number;
}

export type SuggestedDayMode = 'replace' | 'fill_empty';

/** One ranked Slot Suggestion item, mirroring the shared `SlotSuggestionItemSchema`. */
export interface SlotSuggestionItem extends SuggestedRecipeDisplay {
  baseServings: number;
  matchesSlot: boolean;
  alreadyPlannedToday: boolean;
  recentlyPlannedDaysAgo: number | null;
  macrosPerPortion: MacroTotals | null;
}

export interface SlotSuggestionRanking {
  /** `true` when fewer than 3 owned recipes matched the slot and all owned recipes were included. */
  usedFallback: boolean;
  items: SlotSuggestionItem[];
}

export interface RankSlotSuggestionsInput {
  slot: MealSlot;
  recipes: readonly SuggestableRecipe[];
  /** Recipe ids already planned on the suggested day (any slot) — deprioritized last. */
  plannedTodayRecipeIds?: readonly string[];
  /** Recipes planned inside the 3-day variety window before the suggested day. */
  recentlyPlanned?: readonly RecentlyPlannedRecipe[];
  /** How many items to return; defaults to 10. */
  limit?: number;
  /** Shuffle seed; the same seed yields an identical order; defaults to 0. */
  seed?: number;
}

export interface LighterSwapTarget extends SuggestedRecipeDisplay {
  /** Current personal kcal of the target entry (resolved macros at its Eat Portions). */
  currentKcal: number;
  eatPortions: number;
  eatUnit: EatUnit;
  /** The target recipe's unit conversions (needed for non-`portion` eat units). */
  unitConversions: UnitConversionTable;
  /** Cached per-portion macros of the target recipe; `null` disables the self-reduction candidate. */
  perPortionMacros: MacroTotals | null;
}

export interface RankLighterSwapsInput {
  target: LighterSwapTarget;
  /** All owned recipes considered as swap candidates. */
  candidates: readonly SuggestableRecipe[];
  /** Total personal kcal across the day so far. */
  dailyKcal: number;
  /** Daily kcal goal; `null` in Simple Mode or when unset (no candidate ever fits the goal). */
  dailyKcalGoal: number | null;
}

/** One Lighter Swap candidate, mirroring the shared `LighterSwapCandidateSchema`. */
export interface LighterSwapCandidate extends SuggestedRecipeDisplay {
  kind: 'self_reduction' | 'recipe';
  /** Always `1` — swaps reset the Eat Portions. */
  eatPortions: number;
  /** Always `'portion'` — swaps reset the Eat Unit. */
  eatUnit: EatUnit;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  kcalSaved: number;
  fitsDailyGoal: boolean;
}

export interface BuildSuggestedDayPlanInput {
  /** `replace` evaluates all four canonical slots; `fill_empty` only slots not in `occupiedSlots`. */
  mode: SuggestedDayMode;
  recipes: readonly SuggestableRecipe[];
  /** Slots already occupied on the suggested day. */
  occupiedSlots?: readonly MealSlot[];
  /** Daily kcal goal; a non-null goal switches the plan to Macro Mode (goal-fit selection). */
  dailyKcalGoal: number | null;
  /**
   * Personal macro totals of the day's existing entries (null-macro entries contribute zero).
   * `fill_empty` subtracts them from the remaining budget and sums them into `totals`;
   * `replace` ignores them because applying the plan deletes the existing entries.
   */
  existingDayMacros?: MacroTotals;
  /**
   * Recipe ids already planned on the suggested day (any slot). `fill_empty` excludes them
   * from candidate picks — applying the plan keeps the existing entries, so re-picking one
   * would be a same-day duplicate. `replace` deliberately ignores them: applying the plan
   * deletes the day's entries first, so reusing them is not a duplicate.
   */
  existingRecipeIds?: readonly string[];
  /** Recipes planned inside the 3-day variety window before the suggested day (Simple Mode). */
  recentlyPlanned?: readonly RecentlyPlannedRecipe[];
  /** Shuffle seed for deterministic tie-breaks; defaults to 0. */
  seed?: number;
}

/** One suggested Meal Plan Entry pick, mirroring the shared `SuggestedDayPickSchema`. */
export interface SuggestedDayPick extends SuggestedRecipeDisplay {
  slot: MealSlot;
  /** `roundToHalfStep(baseServings)` — the default Cook Portions. */
  cookPortions: number;
  /** Always `1` with `eatUnit: 'portion'` — the default Eat Portions. */
  eatPortions: number;
  eatUnit: EatUnit;
  /** `null` when the recipe's macros are unavailable (totals stay incomplete there). */
  macros: MacroTotals | null;
}

export interface SuggestedDayPlan {
  /** Picks in canonical slot order; a slot stays empty when no recipe is left for it. */
  picks: SuggestedDayPick[];
  occupiedSlots: MealSlot[];
  /** Projected day totals after applying the picks. */
  totals: MacroTotals;
  /** Slots whose picked recipe has unavailable macros. */
  missingMacroSlots: MealSlot[];
  dailyKcalGoal: number | null;
}
