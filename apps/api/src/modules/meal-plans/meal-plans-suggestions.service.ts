import { PrismaService } from '@core/index';
import {
  buildSuggestedDayPlan,
  rankLighterSwaps,
  rankSlotSuggestions,
  type RecentlyPlannedRecipe,
  roundToHalfStep,
  type SuggestableRecipe,
  sumMacros,
} from '@kajet/nutrition-engine';
import {
  type ApplySuggestedDayInput,
  type LighterSwapQuery,
  type LighterSwapResponse,
  type MacroProfile,
  MacroProfileSchema,
  type MealPlanEntryResponse,
  type SlotSuggestionQuery,
  type SlotSuggestionResponse,
  type SuggestDayRequest,
  type SuggestDayResponse,
  UnitConversionsSchema,
} from '@kajet/shared-contracts';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { AppMode, EatUnit, Prisma } from '../../generated/prisma/client';
import { CONTRACT_TO_MEAL_SLOT, MEAL_SLOT_TO_CONTRACT } from '../recipes/recipe.mapper';
import {
  collectComponentReferenceIds,
  type ComponentRecipeMacros,
  type ComponentRecipeMacroSource,
  computeEntryMacros,
  deriveEntryKind,
  EAT_UNIT_TO_CONTRACT,
  LIGHTER_TARGET_SELECT,
  type LighterTargetRecord,
  mapMealPlanEntryToResponse,
  MEAL_PLAN_ENTRY_SELECT,
  type MealPlanEntryRecord,
  parsePlanDate,
  parseStoredComponents,
} from './meal-plan.mapper';

/**
 * Smart Suggestions endpoints (Slice 5, #72): loads the Member's owned-recipe
 * pool, day entries, and goals, delegates ranking to the pure
 * `@kajet/nutrition-engine` functions, and persists previewed picks atomically.
 * Every read is scoped to the caller's `userId`; the apply transaction
 * re-verifies ownership of every picked `recipeId` before writing anything.
 */
@Injectable()
export class MealPlansSuggestionsService {
  /** Milliseconds per UTC day, for the plan-date arithmetic of the 3-day variety window. */
  readonly #msPerDay = 86_400_000;

  /** The 3-day variety window before the suggested plan date (`planDate - 3d .. planDate - 1d`). */
  readonly #varietyWindowDays = 3;

  readonly #prisma: PrismaService;

  constructor(prisma: PrismaService) {
    this.#prisma = prisma;
  }

  async suggestForSlot(userId: string, query: SlotSuggestionQuery): Promise<SlotSuggestionResponse> {
    const planDate = parsePlanDate(query.date);
    const [recipes, dayEntries, varietyEntries] = await Promise.all([
      this.#loadOwnedRecipes(userId),
      this.#loadEntries(userId, planDate, planDate),
      this.#loadVarietyWindowEntries(userId, planDate),
    ]);

    const ranking = rankSlotSuggestions({
      slot: query.slot,
      recipes,
      plannedTodayRecipeIds: this.#plannedRecipeIds(dayEntries),
      recentlyPlanned: this.#varietyRecipes(varietyEntries, planDate),
      limit: query.limit,
      seed: query.seed,
    });

    return {
      planDate: query.date,
      slot: query.slot,
      usedFallback: ranking.usedFallback,
      items: ranking.items,
    };
  }

  async suggestLighterSwap(userId: string, query: LighterSwapQuery): Promise<LighterSwapResponse> {
    const record = await this.#prisma.mealPlanEntry.findFirst({
      where: { id: query.entryId, userId },
      select: LIGHTER_TARGET_SELECT,
    });
    if (!record) throw new NotFoundException('Meal plan entry not found');
    const target = this.#assertSwapTarget(record);

    const [dayEntries, recipes, user] = await Promise.all([
      this.#loadEntries(userId, record.planDate, record.planDate),
      this.#loadOwnedRecipes(userId),
      this.#loadUserGoals(userId),
    ]);

    const dayMacros = await this.#resolveEntryMacros(userId, dayEntries);
    const dailyKcal = sumMacros(dayMacros).kcal;
    const dailyKcalGoal = user.appMode === AppMode.macro ? user.dailyKcalGoal : null;

    const candidates = rankLighterSwaps({
      target: {
        recipeId: target.recipeId,
        title: target.title,
        imageUrl: target.imageUrl,
        totalTimeMinutes: target.totalTimeMinutes,
        currentKcal: target.currentKcal,
        eatPortions: record.eatPortions,
        eatUnit: EAT_UNIT_TO_CONTRACT[record.eatUnit],
        unitConversions: UnitConversionsSchema.safeParse(record.recipe?.unitConversions ?? {}).data ?? {},
        perPortionMacros: target.perPortionMacros,
      },
      candidates: recipes,
      dailyKcal,
      dailyKcalGoal,
    });

    return {
      targetEntryId: record.id,
      targetSlot: MEAL_SLOT_TO_CONTRACT[record.slot],
      targetRecipeId: target.recipeId,
      targetTitle: target.title,
      currentKcal: target.currentKcal,
      dailyKcal,
      dailyKcalGoal,
      overKcal: dailyKcalGoal !== null ? Math.max(0, dailyKcal - dailyKcalGoal) : 0,
      candidates,
    };
  }

  async suggestDay(userId: string, input: SuggestDayRequest): Promise<SuggestDayResponse> {
    const planDate = parsePlanDate(input.planDate);
    const [recipes, user, dayEntries, varietyEntries] = await Promise.all([
      this.#loadOwnedRecipes(userId),
      this.#loadUserGoals(userId),
      this.#loadEntries(userId, planDate, planDate),
      this.#loadVarietyWindowEntries(userId, planDate),
    ]);

    const existingDayMacros = sumMacros(await this.#resolveEntryMacros(userId, dayEntries));
    const plan = buildSuggestedDayPlan({
      mode: input.mode,
      recipes,
      occupiedSlots: dayEntries.map(entry => MEAL_SLOT_TO_CONTRACT[entry.slot]),
      dailyKcalGoal: user.appMode === AppMode.macro ? user.dailyKcalGoal : null,
      existingDayMacros,
      existingRecipeIds: this.#plannedRecipeIds(dayEntries),
      recentlyPlanned: this.#varietyRecipes(varietyEntries, planDate),
      seed: input.seed,
    });

    return {
      planDate: input.planDate,
      mode: input.mode,
      picks: plan.picks,
      occupiedSlots: plan.occupiedSlots,
      totals: plan.totals,
      missingMacroSlots: plan.missingMacroSlots,
      dailyKcalGoal: plan.dailyKcalGoal,
    };
  }

  async applySuggestedDay(userId: string, input: ApplySuggestedDayInput): Promise<MealPlanEntryResponse[]> {
    const planDate = parsePlanDate(input.planDate);
    await this.#writeSuggestedDayPicks(userId, planDate, input);

    const records = await this.#prisma.mealPlanEntry.findMany({
      where: { userId, planDate },
      orderBy: [{ slot: 'asc' }],
      select: MEAL_PLAN_ENTRY_SELECT,
    });
    return this.#mapRecords(userId, records);
  }

  /**
   * Persists a previewed pick list in a single transaction: ownership of every
   * `recipeId` is verified first (404 aborts the whole apply, nothing written),
   * `replace` deletes the plan date's entries before inserting, and `fill_empty`
   * re-checks inside the transaction and skips slots occupied concurrently.
   * Stored rows always use server-computed `cookPortions = roundToHalfStep(recipe.baseServings)`
   * with `eatPortions: 1`, `eatUnit: 'portion'`, and `eatingOut: false`.
   */
  async #writeSuggestedDayPicks(userId: string, planDate: Date, input: ApplySuggestedDayInput): Promise<void> {
    const recipeIds = [...new Set(input.picks.map(pick => pick.recipeId))];

    await this.#prisma.$transaction(async tx => {
      const owned = await tx.recipe.findMany({
        where: { id: { in: recipeIds }, ownerUserId: userId },
        select: { id: true, baseServings: true },
      });
      if (owned.length !== recipeIds.length) throw new NotFoundException('Recipe not found');
      const baseServingsById = new Map(owned.map(recipe => [recipe.id, recipe.baseServings]));

      let picks = input.picks;
      if (input.mode === 'replace') {
        await tx.mealPlanEntry.deleteMany({ where: { userId, planDate } });
      } else {
        const occupied = await tx.mealPlanEntry.findMany({
          where: { userId, planDate },
          select: { slot: true },
        });
        const occupiedSlots = new Set(occupied.map(entry => entry.slot));
        picks = picks.filter(pick => !occupiedSlots.has(pick.slot));
      }

      if (picks.length === 0) return;

      await tx.mealPlanEntry.createMany({
        data: picks.map(pick => {
          const baseServings = baseServingsById.get(pick.recipeId);
          if (baseServings === undefined) throw new NotFoundException('Recipe not found');
          return {
            userId,
            planDate,
            slot: CONTRACT_TO_MEAL_SLOT[pick.slot],
            recipeId: pick.recipeId,
            cookPortions: roundToHalfStep(baseServings),
            eatPortions: 1,
            eatUnit: EatUnit.portion,
            eatingOut: false,
          };
        }),
      });
    });
  }

  /**
   * Validates the Lighter Swap target against the swap-eligible shape: an active
   * recipe entry with cached macros. `Eating Out`, Compound Meal, Quick Kcal,
   * deleted-recipe history (recipeId cleared by `SetNull`), and null-macro
   * recipes are all 400 rejections.
   */
  #assertSwapTarget(record: LighterTargetRecord): {
    recipeId: string;
    title: string;
    imageUrl: string | null;
    totalTimeMinutes: number;
    currentKcal: number;
    perPortionMacros: MacroProfile;
  } {
    if (record.eatingOut) {
      throw new BadRequestException('Eating Out entries cannot be swapped to lighter alternatives');
    }
    if (deriveEntryKind(record) !== 'recipe') {
      throw new BadRequestException('Only recipe entries can be swapped to lighter alternatives');
    }
    if (record.recipeId === null || record.recipe === null) {
      throw new BadRequestException('Deleted-recipe history entries cannot be swapped to lighter alternatives');
    }

    const perPortionMacros = this.#parseMacros(record.recipe.cachedPerPortionMacros);
    if (!perPortionMacros) {
      throw new BadRequestException('Entries without resolved recipe macros cannot be swapped');
    }

    const computed = computeEntryMacros(record);
    if (computed === null) {
      throw new BadRequestException('Entries without resolved recipe macros cannot be swapped');
    }

    return {
      recipeId: record.recipeId,
      title: record.recipe.title,
      imageUrl: record.recipe.imageUrl,
      totalTimeMinutes: record.recipe.totalTimeMinutes,
      currentKcal: computed.kcal,
      perPortionMacros,
    };
  }

  /** Parses cached recipe macros JSONB into macro totals, or `null` when unavailable or malformed. */
  #parseMacros(value: Prisma.JsonValue): MacroProfile | null {
    if (value === null) return null;
    const parsed = MacroProfileSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
  }

  /** Loads the Member's owned recipes as the engine's suggestable pool (null-macro recipes stay in, the engine filters them). */
  async #loadOwnedRecipes(userId: string): Promise<SuggestableRecipe[]> {
    const records = await this.#prisma.recipe.findMany({
      where: { ownerUserId: userId },
      select: {
        id: true,
        title: true,
        imageUrl: true,
        totalTimeMinutes: true,
        baseServings: true,
        defaultSlots: true,
        cachedPerPortionMacros: true,
      },
    });
    return records.map(record => ({
      id: record.id,
      title: record.title,
      imageUrl: record.imageUrl,
      totalTimeMinutes: record.totalTimeMinutes,
      baseServings: record.baseServings,
      defaultSlots: record.defaultSlots,
      cachedPerPortionMacros: this.#parseMacros(record.cachedPerPortionMacros),
    }));
  }

  #loadEntries(userId: string, start: Date, end: Date): Promise<MealPlanEntryRecord[]> {
    return this.#prisma.mealPlanEntry.findMany({
      where: { userId, planDate: { gte: start, lte: end } },
      select: MEAL_PLAN_ENTRY_SELECT,
    });
  }

  #loadVarietyWindowEntries(userId: string, planDate: Date): Promise<{ planDate: Date; recipeId: string | null }[]> {
    const msPerDay = this.#msPerDay;
    const varietyWindowDays = this.#varietyWindowDays;
    return this.#prisma.mealPlanEntry.findMany({
      where: {
        userId,
        planDate: {
          gte: new Date(planDate.getTime() - varietyWindowDays * msPerDay),
          lte: new Date(planDate.getTime() - msPerDay),
        },
      },
      select: { planDate: true, recipeId: true },
    });
  }

  async #loadUserGoals(userId: string): Promise<{ appMode: AppMode; dailyKcalGoal: number | null }> {
    const user = await this.#prisma.user.findUnique({
      where: { id: userId },
      select: { appMode: true, dailyKcalGoal: true },
    });
    if (!user) throw new NotFoundException('Member not found');
    return user;
  }

  #plannedRecipeIds(entries: readonly { recipeId: string | null }[]): string[] {
    return entries.flatMap(entry => (entry.recipeId === null ? [] : [entry.recipeId]));
  }

  #varietyRecipes(
    entries: readonly { planDate: Date; recipeId: string | null }[],
    planDate: Date
  ): RecentlyPlannedRecipe[] {
    const msPerDay = this.#msPerDay;
    const varietyWindowDays = this.#varietyWindowDays;
    return entries.flatMap(entry => {
      if (entry.recipeId === null) return [];
      const daysAgo = Math.round((planDate.getTime() - entry.planDate.getTime()) / msPerDay);
      return daysAgo >= 1 && daysAgo <= varietyWindowDays ? [{ recipeId: entry.recipeId, daysAgo }] : [];
    });
  }

  /** Resolves each entry's personal macros (Compound Meal components resolved Member-owned), skipping unavailable ones. */
  async #resolveEntryMacros(userId: string, records: readonly MealPlanEntryRecord[]): Promise<MacroProfile[]> {
    if (records.length === 0) return [];

    const components = records.flatMap(record => parseStoredComponents(record.components) ?? []);
    const { recipeIds } = collectComponentReferenceIds(components);
    let componentRecipes: ComponentRecipeMacros | undefined;
    if (recipeIds.length > 0) {
      const recipes = await this.#prisma.recipe.findMany({
        where: { id: { in: recipeIds }, ownerUserId: userId },
        select: { id: true, cachedPerPortionMacros: true, unitConversions: true },
      });
      componentRecipes = new Map<string, ComponentRecipeMacroSource>(recipes.map(recipe => [recipe.id, recipe]));
    }

    return records.flatMap(record => {
      const macros = computeEntryMacros(record, componentRecipes);
      return macros === null ? [] : [macros];
    });
  }

  /** Maps persisted records to responses, resolving Compound Meal component recipes once per batch (Member-owned references only). */
  async #mapRecords(userId: string, records: readonly MealPlanEntryRecord[]): Promise<MealPlanEntryResponse[]> {
    if (records.length === 0) return [];

    const components = records.flatMap(record => parseStoredComponents(record.components) ?? []);
    const { recipeIds } = collectComponentReferenceIds(components);
    if (recipeIds.length === 0) return records.map(record => mapMealPlanEntryToResponse(record));

    const recipes = await this.#prisma.recipe.findMany({
      where: { id: { in: recipeIds }, ownerUserId: userId },
      select: { id: true, cachedPerPortionMacros: true, unitConversions: true },
    });
    const componentRecipes: ComponentRecipeMacros = new Map(recipes.map(recipe => [recipe.id, recipe]));
    return records.map(record => mapMealPlanEntryToResponse(record, componentRecipes));
  }
}
