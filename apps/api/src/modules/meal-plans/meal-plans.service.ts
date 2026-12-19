import { PrismaService, toPrismaJson } from '@core/index';
import type {
  CompoundMealComponent,
  CreateMealPlanEntryInput,
  MacroProfile,
  MealPlanEntryResponse,
  MealPlanWeekQuery,
  RepeatDayInput,
  UpdateMealPlanEntryInput,
} from '@kajet/shared-contracts';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { IngredientUnit, Prisma, ProductSource, SupermarketAisle } from '../../generated/prisma/client';
import { CONTRACT_TO_MEAL_SLOT } from '../recipes/recipe.mapper';
import {
  collectComponentReferenceIds,
  type ComponentRecipeMacros,
  type ComponentRecipeMacroSource,
  CONTRACT_TO_EAT_UNIT,
  isoWeekWindow,
  mapMealPlanEntryToResponse,
  MEAL_PLAN_ENTRY_SELECT,
  type MealPlanEntryRecord,
  parsePlanDate,
  parseStoredComponents,
} from './meal-plan.mapper';

/** The label + macros `saveQuickAsProduct` snapshots into a personal Product (issue #54). */
interface QuickSaveSnapshot {
  name: string;
  macros: MacroProfile;
}

@Injectable()
export class MealPlansService {
  readonly #prisma: PrismaService;
  readonly #entryNotFoundMessage = 'Meal plan entry not found';

  constructor(prisma: PrismaService) {
    this.#prisma = prisma;
  }

  async listWeek(userId: string, query: MealPlanWeekQuery): Promise<MealPlanEntryResponse[]> {
    const { start, end } = isoWeekWindow(parsePlanDate(query.weekStart));
    const records = await this.#prisma.mealPlanEntry.findMany({
      where: { userId, planDate: { gte: start, lte: end } },
      orderBy: [{ planDate: 'asc' }, { slot: 'asc' }],
      select: MEAL_PLAN_ENTRY_SELECT,
    });
    return this.#mapRecords(userId, records);
  }

  async create(userId: string, input: CreateMealPlanEntryInput): Promise<MealPlanEntryResponse> {
    if (input.recipeId) await this.#assertRecipeOwnership(userId, input.recipeId);
    await this.#assertComponentOwnership(userId, input.components);

    if (input.saveQuickAsProduct) {
      const snapshot = this.#assertQuickSaveSnapshot(input);
      return this.#createQuickEntryWithProduct(userId, input, snapshot);
    }

    const created = await this.#prisma.mealPlanEntry.create({
      data: this.#entryWriteData(userId, input),
      select: MEAL_PLAN_ENTRY_SELECT,
    });

    return this.#mapRecord(userId, created);
  }

  async update(userId: string, entryId: string, input: UpdateMealPlanEntryInput): Promise<MealPlanEntryResponse> {
    const existing = await this.#prisma.mealPlanEntry.findFirst({
      where: { id: entryId, userId },
      select: MEAL_PLAN_ENTRY_SELECT,
    });
    if (!existing) throw new NotFoundException(this.#entryNotFoundMessage);

    if (input.saveQuickAsProduct) {
      throw new BadRequestException('saveQuickAsProduct is only supported when creating a Meal Plan Entry');
    }
    if (input.recipeId) await this.#assertRecipeOwnership(userId, input.recipeId);
    await this.#assertComponentOwnership(userId, input.components);
    this.#assertUpdatedShapeConsistent(input, existing);

    const updated = await this.#prisma.mealPlanEntry.update({
      where: { id: entryId },
      data: this.#buildUpdateData(input),
      select: MEAL_PLAN_ENTRY_SELECT,
    });

    return this.#mapRecord(userId, updated);
  }

  async remove(userId: string, entryId: string): Promise<void> {
    const deleted = await this.#prisma.mealPlanEntry.deleteMany({
      where: { id: entryId, userId },
    });
    if (deleted.count === 0) throw new NotFoundException(this.#entryNotFoundMessage);
  }

  async repeatDay(userId: string, input: RepeatDayInput): Promise<MealPlanEntryResponse[]> {
    if (input.sourceDate === input.targetDate) {
      throw new BadRequestException('sourceDate and targetDate must be different days');
    }

    const sourceDay = parsePlanDate(input.sourceDate);
    const targetDay = parsePlanDate(input.targetDate);

    await this.#prisma.$transaction(async tx => {
      const sourceEntries = await tx.mealPlanEntry.findMany({
        where: { userId, planDate: sourceDay },
        orderBy: { slot: 'asc' },
      });

      await this.#assertClonedComponentReferences(userId, sourceEntries);

      if (input.mode === 'replace') {
        await tx.mealPlanEntry.deleteMany({ where: { userId, planDate: targetDay } });
      }

      if (sourceEntries.length > 0) {
        await tx.mealPlanEntry.createMany({
          data: sourceEntries.map(entry => ({
            userId,
            householdId: entry.householdId,
            planDate: targetDay,
            slot: entry.slot,
            recipeId: entry.recipeId,
            cookPortions: entry.cookPortions,
            eatPortions: entry.eatPortions,
            eatUnit: entry.eatUnit,
            eatingOut: entry.eatingOut,
            customLabel: entry.customLabel,
            quickMacros: this.#jsonToWrite(entry.quickMacros),
            components: this.#jsonToWrite(entry.components),
          })),
        });
      }
    });

    const targetRecords = await this.#prisma.mealPlanEntry.findMany({
      where: { userId, planDate: targetDay },
      orderBy: { slot: 'asc' },
      select: MEAL_PLAN_ENTRY_SELECT,
    });
    return this.#mapRecords(userId, targetRecords);
  }

  /** Maps an absent, SQL-null, or present JSONB value into Prisma write input (SQL NULL for absent/null). */
  #jsonToWrite(value: Prisma.JsonValue | null | undefined): Prisma.NullableJsonNullValueInput | Prisma.InputJsonValue {
    return value === undefined || value === null ? Prisma.DbNull : toPrismaJson(value);
  }

  /** Maps a create input onto the Prisma write data shared by the plain and transactional Quick paths. */
  #entryWriteData(userId: string, input: CreateMealPlanEntryInput): Prisma.MealPlanEntryUncheckedCreateInput {
    return {
      userId,
      planDate: parsePlanDate(input.planDate),
      slot: CONTRACT_TO_MEAL_SLOT[input.slot],
      recipeId: input.recipeId ?? null,
      cookPortions: input.cookPortions,
      eatPortions: input.eatPortions,
      eatUnit: CONTRACT_TO_EAT_UNIT[input.eatUnit],
      eatingOut: input.eatingOut,
      customLabel: input.customLabel ?? null,
      quickMacros: this.#jsonToWrite(input.quickMacros),
      components: this.#componentsToWrite(input.components),
    };
  }

  /**
   * Issue #54 (G10): atomically snapshots the Quick Kcal macros into a personal
   * Product (`defaultUnit: 'pcs'`, `gramsPerPiece: 100`, so per-100g === per-serving)
   * and creates the Meal Plan Entry inside one transaction, so a failed entry
   * write can never leave an orphan Product behind.
   */
  async #createQuickEntryWithProduct(
    userId: string,
    input: CreateMealPlanEntryInput,
    snapshot: QuickSaveSnapshot
  ): Promise<MealPlanEntryResponse> {
    const created = await this.#prisma.$transaction(async tx => {
      await tx.product.create({
        data: {
          source: ProductSource.personal,
          ownerUserId: userId,
          name: snapshot.name,
          brand: null,
          aisle: SupermarketAisle.other,
          defaultUnit: IngredientUnit.pcs,
          gramsPerPiece: 100,
          kcalPer100: snapshot.macros.kcal,
          proteinPer100: snapshot.macros.proteinG,
          carbsPer100: snapshot.macros.carbsG,
          fatPer100: snapshot.macros.fatG,
        },
      });

      return tx.mealPlanEntry.create({
        data: this.#entryWriteData(userId, input),
        select: MEAL_PLAN_ENTRY_SELECT,
      });
    });

    return this.#mapRecord(userId, created);
  }

  /**
   * `saveQuickAsProduct` (issue #54) snapshots the Quick Kcal macros into a
   * personal Product named after the entry's label: both the macros and the
   * label are required, and the check runs before any write.
   */
  #assertQuickSaveSnapshot(input: CreateMealPlanEntryInput): QuickSaveSnapshot {
    if (!input.quickMacros) {
      throw new BadRequestException('saveQuickAsProduct requires quickMacros to snapshot into the Product');
    }
    if (!input.customLabel) {
      throw new BadRequestException('saveQuickAsProduct requires a customLabel naming the saved Product');
    }
    return { name: input.customLabel, macros: input.quickMacros };
  }

  /** Persists validated components, normalizing an absent or empty array to SQL NULL (a Compound Meal needs >= 1 component). */
  #componentsToWrite(
    components: readonly CompoundMealComponent[] | null | undefined
  ): Prisma.NullableJsonNullValueInput | Prisma.InputJsonValue {
    if (!components || components.length === 0) return Prisma.DbNull;
    return toPrismaJson(components);
  }

  /** Maps an update input onto Prisma write data, keeping only the provided partial fields. */
  #buildUpdateData(input: UpdateMealPlanEntryInput): Prisma.MealPlanEntryUpdateInput {
    return {
      ...(input.planDate !== undefined ? { planDate: parsePlanDate(input.planDate) } : {}),
      ...(input.slot !== undefined ? { slot: CONTRACT_TO_MEAL_SLOT[input.slot] } : {}),
      ...(input.recipeId !== undefined ? { recipeId: input.recipeId } : {}),
      ...(input.cookPortions !== undefined ? { cookPortions: input.cookPortions } : {}),
      ...(input.eatPortions !== undefined ? { eatPortions: input.eatPortions } : {}),
      ...(input.eatUnit !== undefined ? { eatUnit: CONTRACT_TO_EAT_UNIT[input.eatUnit] } : {}),
      ...(input.eatingOut !== undefined ? { eatingOut: input.eatingOut } : {}),
      ...(input.customLabel !== undefined ? { customLabel: input.customLabel } : {}),
      ...(input.quickMacros !== undefined ? { quickMacros: this.#jsonToWrite(input.quickMacros) } : {}),
      ...(input.components !== undefined ? { components: this.#componentsToWrite(input.components) } : {}),
    };
  }

  /**
   * Merges the update input with the stored row and enforces ADR-0003's strict XOR
   * against the RESULTING shape (the contract can only see the input): adding
   * `components` or `quickMacros` to a recipe-backed row (or vice versa) is a 400,
   * and an update that would leave no shape still requires a `customLabel`
   * (deleted-recipe history).
   */
  #assertUpdatedShapeConsistent(input: UpdateMealPlanEntryInput, existing: MealPlanEntryRecord): void {
    const nextRecipeId = input.recipeId !== undefined ? input.recipeId : existing.recipeId;
    const nextComponents = input.components !== undefined ? input.components : existing.components;
    const nextQuickMacros = input.quickMacros !== undefined ? input.quickMacros : existing.quickMacros;
    const nextCustomLabel = input.customLabel ?? existing.customLabel;
    const nextShapeCount =
      (nextRecipeId !== null ? 1 : 0) +
      (Array.isArray(nextComponents) && nextComponents.length > 0 ? 1 : 0) +
      (nextQuickMacros !== null ? 1 : 0);
    if (nextShapeCount > 1) {
      throw new BadRequestException('MealPlanEntry accepts at most one of recipeId, components, or quickMacros');
    }
    if (nextShapeCount === 0 && !nextCustomLabel) {
      throw new BadRequestException(
        'MealPlanEntry requires recipeId, components, quickMacros, or customLabel (deleted-recipe history)'
      );
    }
  }

  /** Maps records to responses, resolving Compound Meal component recipes once per batch (Member-owned references only). */
  async #mapRecords(userId: string, records: readonly MealPlanEntryRecord[]): Promise<MealPlanEntryResponse[]> {
    if (records.length === 0) return [];

    const components = records.flatMap(record => parseStoredComponents(record.components) ?? []);
    const { recipeIds } = collectComponentReferenceIds(components);
    if (recipeIds.length === 0) return records.map(record => mapMealPlanEntryToResponse(record));

    const recipes = await this.#prisma.recipe.findMany({
      where: { id: { in: recipeIds }, ownerUserId: userId },
      select: { id: true, cachedPerPortionMacros: true, unitConversions: true },
    });
    const componentRecipes: ComponentRecipeMacros = new Map<string, ComponentRecipeMacroSource>(
      recipes.map(recipe => [recipe.id, recipe])
    );
    return records.map(record => mapMealPlanEntryToResponse(record, componentRecipes));
  }

  async #mapRecord(userId: string, record: MealPlanEntryRecord): Promise<MealPlanEntryResponse> {
    const [response] = await this.#mapRecords(userId, [record]);
    return response;
  }

  /**
   * Strict write-path isolation (issue #53): every Component `recipeId`/`productId`
   * must exist and be owned by the caller. A foreign or missing reference 404s with
   * the module's existing recipe convention before anything is written.
   */
  async #assertComponentOwnership(
    userId: string,
    components: readonly CompoundMealComponent[] | null | undefined
  ): Promise<void> {
    if (!components || components.length === 0) return;
    const { recipeIds, productIds } = collectComponentReferenceIds(components);

    if (recipeIds.length > 0) {
      const owned = await this.#prisma.recipe.findMany({
        where: { id: { in: recipeIds }, ownerUserId: userId },
        select: { id: true },
      });
      if (owned.length !== recipeIds.length) throw new NotFoundException('Recipe not found');
    }

    if (productIds.length > 0) {
      const owned = await this.#prisma.product.findMany({
        where: { id: { in: productIds }, ownerUserId: userId },
        select: { id: true },
      });
      if (owned.length !== productIds.length) throw new NotFoundException('Product not found');
    }
  }

  /**
   * Repeat-day clones the caller's own entries, whose component references already
   * passed write-time ownership validation. A reference that now exists under
   * ANOTHER Member is a violation the clone must not carry: 404 like every other
   * foreign-reference rejection. References whose Recipe/Product was deleted stay
   * tolerated as inert deleted-recipe history — the read side resolves only
   * Member-owned references and falls back to each component's stored `macrosPer100g`.
   */
  async #assertClonedComponentReferences(
    userId: string,
    sourceEntries: readonly { components: Prisma.JsonValue }[]
  ): Promise<void> {
    const components = sourceEntries.flatMap(entry => parseStoredComponents(entry.components) ?? []);
    const { recipeIds, productIds } = collectComponentReferenceIds(components);
    if (recipeIds.length === 0 && productIds.length === 0) return;

    if (recipeIds.length > 0) {
      const found = await this.#prisma.recipe.findMany({
        where: { id: { in: recipeIds } },
        select: { id: true, ownerUserId: true },
      });
      if (found.some(recipe => recipe.ownerUserId !== userId)) throw new NotFoundException('Recipe not found');
    }

    if (productIds.length > 0) {
      const found = await this.#prisma.product.findMany({
        where: { id: { in: productIds } },
        select: { id: true, ownerUserId: true },
      });
      if (found.some(product => product.ownerUserId !== null && product.ownerUserId !== userId)) {
        throw new NotFoundException('Product not found');
      }
    }
  }

  async #assertRecipeOwnership(userId: string, recipeId: string): Promise<void> {
    const recipe = await this.#prisma.recipe.findFirst({
      where: { id: recipeId, ownerUserId: userId },
      select: { id: true },
    });
    if (!recipe) throw new NotFoundException('Recipe not found');
  }
}
