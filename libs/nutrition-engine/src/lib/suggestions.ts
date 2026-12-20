import { resolveEatPortionMultiplier, roundToHalfStep, sumMacros } from './scaling.js';
import type {
  BuildSuggestedDayPlanInput,
  LighterSwapCandidate,
  MacroTotals,
  MealSlot,
  RankLighterSwapsInput,
  RankSlotSuggestionsInput,
  RecentlyPlannedRecipe,
  SlotSuggestionItem,
  SlotSuggestionRanking,
  SuggestableRecipe,
  SuggestedDayMode,
  SuggestedDayPick,
  SuggestedDayPlan,
  SuggestedRecipeDisplay,
} from './types.js';

/**
 * Smart Suggestions ranking (Slice 5, #71/#72): pure, deterministic, seeded
 * ranking functions consumed server-side by `apps/api`. Zero framework and
 * Node dependencies — the same `seed` always yields one identical order and a
 * different seed reshuffles ties deterministically (the `Shuffle` button).
 */

/** The four canonical Meal Slots in planner order. */
export const CANONICAL_MEAL_SLOTS: readonly MealSlot[] = ['breakfast', 'lunch_dinner', 'supper', 'snack_other'];

/**
 * Deterministic tie-break: a djb2 hash of the recipeId permuted by a
 * seed-dependent odd multiplier (`Math.imul`, bijective mod 2^32), so the
 * same seed always yields one order and a different seed reshuffles ties.
 */
function seededOrder(seed: number, recipeId: string): number {
  let hash = 5381;
  for (let index = 0; index < recipeId.length; index += 1) {
    hash = (hash * 33 + recipeId.charCodeAt(index)) % 4294967296;
  }
  return Math.imul(hash, Math.imul(seed * 2 + 1, 2654435761));
}

function compareIds(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

/**
 * Defensive fallbacks for direct library consumers: the API level always sends
 * explicit values because `SlotSuggestionQuerySchema` applies the contract
 * defaults (`limit: 10`, `seed: 0`), so these only guard standalone engine calls.
 */
function resolveLimit(limit: number | undefined): number {
  if (limit === undefined) return 10;
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('limit must be a positive integer');
  return limit;
}

function resolveSeed(seed: number | undefined): number {
  if (seed === undefined) return 0;
  if (!Number.isInteger(seed) || seed < 0) throw new RangeError('seed must be a non-negative integer');
  return seed;
}

/** Keeps the most recent mention of each recipe inside the 3-day variety window. */
function resolveRecentDaysAgo(recentlyPlanned: readonly RecentlyPlannedRecipe[] | undefined): Map<string, number> {
  const daysAgoByRecipeId = new Map<string, number>();
  for (const entry of recentlyPlanned ?? []) {
    const current = daysAgoByRecipeId.get(entry.recipeId);
    if (current === undefined || entry.daysAgo < current) {
      daysAgoByRecipeId.set(entry.recipeId, entry.daysAgo);
    }
  }
  return daysAgoByRecipeId;
}

/** Never-planned recipes rank first, then the 3-day variety window, then already-planned-today. */
function slotSuggestionPriority(item: SlotSuggestionItem): number {
  if (item.alreadyPlannedToday) return 2;
  if (item.recentlyPlannedDaysAgo !== null) return 1;
  return 0;
}

/**
 * Slot Suggestion ordering: `defaultSlots` matches first (even in fallback
 * mode), then freshness, then the seeded hash, then recipeId — so one seed
 * always yields one order.
 */
function compareSlotSuggestionItems(left: SlotSuggestionItem, right: SlotSuggestionItem, seed: number): number {
  if (left.matchesSlot !== right.matchesSlot) return left.matchesSlot ? -1 : 1;

  const priorityDiff = slotSuggestionPriority(left) - slotSuggestionPriority(right);
  if (priorityDiff !== 0) return priorityDiff;

  const orderDiff = seededOrder(seed, left.recipeId) - seededOrder(seed, right.recipeId);
  if (orderDiff !== 0) return orderDiff;

  return compareIds(left.recipeId, right.recipeId);
}

/**
 * Ranks owned recipes for one Meal Slot: `defaultSlots` matches first, falling
 * back to all owned recipes (flagged `usedFallback`) when fewer than 3 match.
 * Recipes already planned on the suggested day rank last, recipes planned in
 * the previous 3 days (`planDate - 3d .. planDate - 1d`) rank ahead of those,
 * and `seed` reshuffles ties deterministically.
 */
export function rankSlotSuggestions(input: RankSlotSuggestionsInput): SlotSuggestionRanking {
  const limit = resolveLimit(input.limit);
  const seed = resolveSeed(input.seed);
  const plannedToday = new Set(input.plannedTodayRecipeIds ?? []);
  const recentDaysAgo = resolveRecentDaysAgo(input.recentlyPlanned);

  const slotMatches = input.recipes.filter(recipe => recipe.defaultSlots.includes(input.slot));
  const usedFallback = slotMatches.length < 3;
  const pool = usedFallback ? input.recipes : slotMatches;

  const items = pool
    .map(recipe => ({
      recipeId: recipe.id,
      title: recipe.title,
      imageUrl: recipe.imageUrl,
      totalTimeMinutes: recipe.totalTimeMinutes,
      baseServings: recipe.baseServings,
      matchesSlot: recipe.defaultSlots.includes(input.slot),
      alreadyPlannedToday: plannedToday.has(recipe.id),
      recentlyPlannedDaysAgo: recentDaysAgo.get(recipe.id) ?? null,
      macrosPerPortion: recipe.cachedPerPortionMacros,
    }))
    .sort((left, right) => compareSlotSuggestionItems(left, right, seed))
    .slice(0, limit);

  return { usedFallback, items };
}

function buildLighterSwapCandidate(
  input: RankLighterSwapsInput,
  kind: LighterSwapCandidate['kind'],
  recipeId: string,
  display: Pick<SuggestedRecipeDisplay, 'title' | 'imageUrl' | 'totalTimeMinutes'>,
  macros: MacroTotals
): LighterSwapCandidate {
  const kcalSaved = input.target.currentKcal - macros.kcal;
  return {
    kind,
    recipeId,
    title: display.title,
    imageUrl: display.imageUrl,
    totalTimeMinutes: display.totalTimeMinutes,
    eatPortions: 1,
    eatUnit: 'portion',
    kcal: macros.kcal,
    proteinG: macros.proteinG,
    carbsG: macros.carbsG,
    fatG: macros.fatG,
    kcalSaved,
    fitsDailyGoal: input.dailyKcalGoal !== null && input.dailyKcal - kcalSaved <= input.dailyKcalGoal,
  };
}

/**
 * Ranks Lighter Swap candidates for one Meal Plan Entry: a `self_reduction`
 * candidate (`eatPortions: 1`, `eatUnit: 'portion'`) when the entry's eat
 * multiplier is above 1 and one portion is strictly lighter, plus owned recipes
 * with cached macros strictly below `currentKcal` (never the target recipe
 * itself, never null-macro recipes). Sorted by descending `kcalSaved` with a
 * deterministic recipeId tie-break.
 */
export function rankLighterSwaps(input: RankLighterSwapsInput): LighterSwapCandidate[] {
  const { target } = input;
  const multiplier = resolveEatPortionMultiplier(target.eatPortions, target.eatUnit, target.unitConversions);
  const candidates: LighterSwapCandidate[] = [];

  if (multiplier > 1 && target.perPortionMacros && target.perPortionMacros.kcal < target.currentKcal) {
    candidates.push(
      buildLighterSwapCandidate(input, 'self_reduction', target.recipeId, target, target.perPortionMacros)
    );
  }

  for (const recipe of input.candidates) {
    const macros = recipe.cachedPerPortionMacros;
    if (!macros || recipe.id === target.recipeId || macros.kcal >= target.currentKcal) continue;
    candidates.push(buildLighterSwapCandidate(input, 'recipe', recipe.id, recipe, macros));
  }

  return candidates.sort((left, right) => {
    if (left.kcalSaved !== right.kcalSaved) return right.kcalSaved - left.kcalSaved;
    return compareIds(left.recipeId, right.recipeId);
  });
}

function compareRanks(left: readonly number[], right: readonly number[]): number {
  for (let index = 0; index < left.length; index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Returns the candidate with the smallest rank vector, recipeId breaking ties; `items` must not be empty. */
function pickBestBy(
  items: readonly SuggestableRecipe[],
  ranksOf: (recipe: SuggestableRecipe) => number[]
): SuggestableRecipe {
  let best = items[0];
  let bestRanks = ranksOf(best);
  for (let index = 1; index < items.length; index += 1) {
    const recipe = items[index];
    const ranks = ranksOf(recipe);
    const rankDiff = compareRanks(ranks, bestRanks);
    if (rankDiff < 0 || (rankDiff === 0 && recipe.id < best.id)) {
      best = recipe;
      bestRanks = ranks;
    }
  }
  return best;
}

/** Macro Mode ranks: null-macro recipes first deprioritized, then slot matches, then budget distance, then seed. */
function macroPickRanks(recipe: SuggestableRecipe, slot: MealSlot, remainingBudget: number, seed: number): number[] {
  const macros = recipe.cachedPerPortionMacros;
  return [
    macros ? 0 : 1,
    recipe.defaultSlots.includes(slot) ? 0 : 1,
    macros ? Math.abs(macros.kcal - remainingBudget) : 0,
    seededOrder(seed, recipe.id),
  ];
}

/** Simple Mode ranks: slot matches first, then recipes outside the 3-day variety window, then seed. */
function simplePickRanks(
  recipe: SuggestableRecipe,
  slot: MealSlot,
  recentDaysAgo: Map<string, number>,
  seed: number
): number[] {
  return [
    recipe.defaultSlots.includes(slot) ? 0 : 1,
    recentDaysAgo.has(recipe.id) ? 1 : 0,
    seededOrder(seed, recipe.id),
  ];
}

/** Picks the best recipe for one slot: Simple Mode (null budget) or Macro Mode (budget fit). */
function pickForSlot(
  available: readonly SuggestableRecipe[],
  slot: MealSlot,
  remainingBudget: number | null,
  recentDaysAgo: Map<string, number>,
  seed: number
): SuggestableRecipe {
  if (remainingBudget === null) {
    return pickBestBy(available, recipe => simplePickRanks(recipe, slot, recentDaysAgo, seed));
  }

  const budget = remainingBudget;
  return pickBestBy(available, recipe => macroPickRanks(recipe, slot, budget, seed));
}

/** `fill_empty` budgets against the existing meals; `replace` targets the full goal because existing entries are deleted. */
function resolveRemainingBudget(
  mode: SuggestedDayMode,
  dailyKcalGoal: number | null,
  existingDayMacros: MacroTotals | undefined
): number | null {
  if (dailyKcalGoal === null) return null;
  return mode === 'fill_empty' ? dailyKcalGoal - (existingDayMacros?.kcal ?? 0) : dailyKcalGoal;
}

function resolveDayTotals(
  mode: SuggestedDayMode,
  existingDayMacros: MacroTotals | undefined,
  picks: readonly SuggestedDayPick[]
): MacroTotals {
  const pickMacros = picks.flatMap(pick => (pick.macros ? [pick.macros] : []));
  return mode === 'fill_empty' && existingDayMacros
    ? sumMacros([existingDayMacros, ...pickMacros])
    : sumMacros(pickMacros);
}

/**
 * Builds a whole-day suggestion: `replace` evaluates all four canonical
 * Meal Slots, `fill_empty` only the slots not in `occupiedSlots`. A non-null
 * `dailyKcalGoal` selects Macro Mode — deprioritizing null-macro recipes and
 * picking slot-fitting, non-duplicate recipes closest to the remaining budget;
 * a null goal selects Simple Mode — `defaultSlots` priority, no same-day
 * duplicates, and the 3-day variety window. In `fill_empty` mode,
 * `existingRecipeIds` are excluded from every pick because applying the plan
 * keeps the day's existing entries. Every pick defaults to
 * `cookPortions = roundToHalfStep(baseServings)`, `eatPortions: 1`,
 * `eatUnit: 'portion'`.
 */
export function buildSuggestedDayPlan(input: BuildSuggestedDayPlanInput): SuggestedDayPlan {
  const seed = resolveSeed(input.seed);
  const occupiedSlotSet = new Set(input.occupiedSlots ?? []);
  const occupiedSlots = CANONICAL_MEAL_SLOTS.filter(slot => occupiedSlotSet.has(slot));
  const slots =
    input.mode === 'fill_empty'
      ? CANONICAL_MEAL_SLOTS.filter(slot => !occupiedSlotSet.has(slot))
      : CANONICAL_MEAL_SLOTS;
  const recentDaysAgo = resolveRecentDaysAgo(input.recentlyPlanned);
  let remainingBudget = resolveRemainingBudget(input.mode, input.dailyKcalGoal, input.existingDayMacros);

  // `fill_empty` keeps the day's existing entries, so their recipes must never be
  // re-picked; `replace` deletes them on apply, so existing recipes stay eligible.
  const usedRecipeIds = new Set<string>(input.mode === 'fill_empty' ? (input.existingRecipeIds ?? []) : []);
  const picks: SuggestedDayPick[] = [];
  const missingMacroSlots: MealSlot[] = [];

  for (const slot of slots) {
    const available = input.recipes.filter(recipe => !usedRecipeIds.has(recipe.id));
    if (available.length === 0) continue;

    const best = pickForSlot(available, slot, remainingBudget, recentDaysAgo, seed);
    usedRecipeIds.add(best.id);
    picks.push({
      slot,
      recipeId: best.id,
      title: best.title,
      imageUrl: best.imageUrl,
      totalTimeMinutes: best.totalTimeMinutes,
      cookPortions: roundToHalfStep(best.baseServings),
      eatPortions: 1,
      eatUnit: 'portion',
      macros: best.cachedPerPortionMacros,
    });

    if (best.cachedPerPortionMacros) {
      if (remainingBudget !== null) remainingBudget -= best.cachedPerPortionMacros.kcal;
    } else {
      missingMacroSlots.push(slot);
    }
  }

  return {
    picks,
    occupiedSlots,
    totals: resolveDayTotals(input.mode, input.existingDayMacros, picks),
    missingMacroSlots,
    dailyKcalGoal: input.dailyKcalGoal,
  };
}
