import { PrismaService, toPrismaJson } from '@core/index';
import {
  type CreateMealPlanEntryInput,
  type MealPlanEntryResponse,
  mealPlanEntryShapeCount,
  type MealPlanWeekQuery,
  type RepeatDayInput,
  type UpdateMealPlanEntryInput,
} from '@kajet/shared-contracts';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { Prisma } from '../../generated/prisma/client';
import { CONTRACT_TO_MEAL_SLOT } from '../recipes/recipe.mapper';
import {
  CONTRACT_TO_EAT_UNIT,
  isoWeekWindow,
  mapMealPlanEntryToResponse,
  MEAL_PLAN_ENTRY_SELECT,
  parsePlanDate,
} from './meal-plan.mapper';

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
    return records.map(mapMealPlanEntryToResponse);
  }

  async create(userId: string, input: CreateMealPlanEntryInput): Promise<MealPlanEntryResponse> {
    this.#assertSlice4AShapeSupported(input);
    if (input.recipeId) await this.#assertRecipeOwnership(userId, input.recipeId);

    const created = await this.#prisma.mealPlanEntry.create({
      data: {
        userId,
        planDate: parsePlanDate(input.planDate),
        slot: CONTRACT_TO_MEAL_SLOT[input.slot],
        recipeId: input.recipeId ?? null,
        cookPortions: input.cookPortions,
        eatPortions: input.eatPortions,
        eatUnit: CONTRACT_TO_EAT_UNIT[input.eatUnit],
        eatingOut: input.eatingOut,
        customLabel: input.customLabel ?? null,
      },
      select: MEAL_PLAN_ENTRY_SELECT,
    });

    return mapMealPlanEntryToResponse(created);
  }

  async update(userId: string, entryId: string, input: UpdateMealPlanEntryInput): Promise<MealPlanEntryResponse> {
    const existing = await this.#prisma.mealPlanEntry.findFirst({
      where: { id: entryId, userId },
      select: MEAL_PLAN_ENTRY_SELECT,
    });
    if (!existing) throw new NotFoundException(this.#entryNotFoundMessage);

    this.#assertSlice4AShapeSupported(input);
    if (input.recipeId) await this.#assertRecipeOwnership(userId, input.recipeId);

    const nextRecipeId = input.recipeId !== undefined ? input.recipeId : existing.recipeId;
    const nextCustomLabel = input.customLabel ?? existing.customLabel;
    const nextShapeCount = mealPlanEntryShapeCount({
      recipeId: nextRecipeId,
      components: Array.isArray(existing.components) ? existing.components : null,
      quickMacros: existing.quickMacros,
    });
    if (nextShapeCount === 0 && !nextCustomLabel) {
      throw new BadRequestException(
        'MealPlanEntry requires recipeId, components, quickMacros, or customLabel (deleted-recipe history)'
      );
    }

    const updated = await this.#prisma.mealPlanEntry.update({
      where: { id: entryId },
      data: {
        ...(input.planDate !== undefined ? { planDate: parsePlanDate(input.planDate) } : {}),
        ...(input.slot !== undefined ? { slot: CONTRACT_TO_MEAL_SLOT[input.slot] } : {}),
        ...(input.recipeId !== undefined ? { recipeId: input.recipeId } : {}),
        ...(input.cookPortions !== undefined ? { cookPortions: input.cookPortions } : {}),
        ...(input.eatPortions !== undefined ? { eatPortions: input.eatPortions } : {}),
        ...(input.eatUnit !== undefined ? { eatUnit: CONTRACT_TO_EAT_UNIT[input.eatUnit] } : {}),
        ...(input.eatingOut !== undefined ? { eatingOut: input.eatingOut } : {}),
        ...(input.customLabel !== undefined ? { customLabel: input.customLabel } : {}),
      },
      select: MEAL_PLAN_ENTRY_SELECT,
    });

    return mapMealPlanEntryToResponse(updated);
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
            quickMacros: this.#toCopyableJson(entry.quickMacros),
            components: this.#toCopyableJson(entry.components),
          })),
        });
      }
    });

    const targetRecords = await this.#prisma.mealPlanEntry.findMany({
      where: { userId, planDate: targetDay },
      orderBy: { slot: 'asc' },
      select: MEAL_PLAN_ENTRY_SELECT,
    });
    return targetRecords.map(mapMealPlanEntryToResponse);
  }

  /** Copies a stored JSONB value into a write input, mapping SQL NULL to `Prisma.DbNull`. */
  #toCopyableJson(value: Prisma.JsonValue): Prisma.NullableJsonNullValueInput | Prisma.InputJsonValue {
    return value === null ? Prisma.DbNull : toPrismaJson(value);
  }

  /** Slice 4A persists recipe-backed entries only; Compound Meals (4B) and Quick Kcal (4C) are rejected with a clear 400. */
  #assertSlice4AShapeSupported(input: {
    components?: readonly unknown[] | null;
    quickMacros?: unknown;
    saveQuickAsProduct?: boolean;
  }): void {
    if (input.components) {
      throw new BadRequestException('Compound meal entries are not supported yet (Slice 4B)');
    }
    if (input.quickMacros) {
      throw new BadRequestException('Quick Kcal entries are not supported yet (Slice 4C)');
    }
    if (input.saveQuickAsProduct) {
      throw new BadRequestException('Saving Quick Kcal as a Product is not supported yet (Slice 4C)');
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
