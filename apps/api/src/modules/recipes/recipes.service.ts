import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService, toPrismaJson } from '@core/index';
import { calculateRecipePerPortionMacros } from '@kajet/nutrition-engine';
import type {
  CreateRecipeInput,
  RecipeIngredient,
  RecipeListQuery,
  RecipeMicroStep,
  RecipeOriginType,
  RecipeResponse,
  UpdateRecipeInput,
} from '@kajet/shared-contracts';
import { RECIPE_ERROR_CODES } from '@kajet/shared-contracts';

import { Prisma, SupermarketAisle } from '../../generated/prisma/client';
import { resolveActiveHouseholdId } from '../households';
import { CONTRACT_TO_SUPERMARKET_AISLE } from '../products/product.mapper';
import {
  CONTRACT_TO_EQUIPMENT_TYPE,
  CONTRACT_TO_MEAL_SLOT,
  CONTRACT_TO_ORIGIN_TYPE,
  mapRecipeToResponse,
  ORIGIN_TYPE_TO_CONTRACT,
  parseOptionalMacrosJson,
  parseRecipeIngredientsJson,
  parseRecipeStepsJson,
  RECIPE_SELECT,
  type RecipeRecord,
} from './recipe.mapper';

@Injectable()
export class RecipesService {
  readonly #prisma: PrismaService;

  constructor(prisma: PrismaService) {
    this.#prisma = prisma;
  }

  async list(userId: string, query: RecipeListQuery = {}): Promise<RecipeResponse[]> {
    const records = await this.#prisma.recipe.findMany({
      where: {
        ownerUserId: userId,
        ...(query.slot !== undefined ? { defaultSlots: { has: CONTRACT_TO_MEAL_SLOT[query.slot] } } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      select: RECIPE_SELECT,
    });

    const recipes = records.map(mapRecipeToResponse);
    if (!query.search && !query.tag) return recipes;
    return recipes.filter(recipe => this.#matchesQueryFilters(recipe, query));
  }

  async getById(userId: string, recipeId: string): Promise<RecipeResponse> {
    const record = await this.#prisma.recipe.findFirst({
      where: { id: recipeId, ownerUserId: userId },
      select: RECIPE_SELECT,
    });
    if (!record) throw new NotFoundException('Recipe not found');
    return mapRecipeToResponse(record);
  }

  async create(userId: string, input: CreateRecipeInput): Promise<RecipeResponse> {
    this.#assertPrivateImportedInvariant(input.sourceType, input.isPublic);

    const cachedMacros =
      input.perPortionMacrosOverride ?? calculateRecipePerPortionMacros(input.ingredients, input.baseServings);

    const created = await this.#prisma.recipe.create({
      data: {
        ownerUserId: userId,
        title: input.title,
        sourceType: CONTRACT_TO_ORIGIN_TYPE[input.sourceType],
        sourceUrl: input.sourceUrl ?? null,
        sourceAuthor: input.sourceAuthor ?? null,
        sourceAuthorUrl: input.sourceAuthorUrl ?? null,
        isPublic: input.isPublic,
        defaultSlots: (input.defaultSlots ?? []).map(item => CONTRACT_TO_MEAL_SLOT[item]),
        imageUrl: input.imageUrl ?? null,
        tags: input.tags,
        activeTimeMinutes: input.activeTimeMinutes,
        totalTimeMinutes: input.totalTimeMinutes,
        baseServings: input.baseServings,
        equipment: input.equipment.map(item => CONTRACT_TO_EQUIPMENT_TYPE[item]),
        note: input.note ?? null,
        unitConversions: toPrismaJson(input.unitConversions),
        ingredients: toPrismaJson(input.ingredients),
        steps: toPrismaJson(input.steps),
        perPortionMacrosOverride:
          input.perPortionMacrosOverride !== undefined ? toPrismaJson(input.perPortionMacrosOverride) : Prisma.DbNull,
        cachedPerPortionMacros: this.#toNullablePrismaJson(cachedMacros),
      },
      select: RECIPE_SELECT,
    });

    await this.#seedPantryStaples(userId, input.ingredients);

    return mapRecipeToResponse(created);
  }

  async update(userId: string, recipeId: string, input: UpdateRecipeInput): Promise<RecipeResponse> {
    const existing = await this.#prisma.recipe.findFirst({
      where: { id: recipeId, ownerUserId: userId },
      select: RECIPE_SELECT,
    });
    if (!existing) throw new NotFoundException('Recipe not found');

    const cachedMacros = this.#resolveValidatedUpdateMacros(existing, input);
    const data = this.#buildRecipeUpdateData(input, cachedMacros);

    const updated = await this.#prisma.recipe.update({
      where: { id: recipeId },
      data,
      select: RECIPE_SELECT,
    });

    if (input.ingredients !== undefined) await this.#seedPantryStaples(userId, input.ingredients);

    return mapRecipeToResponse(updated);
  }

  async delete(userId: string, recipeId: string): Promise<void> {
    const existing = await this.#prisma.recipe.findFirst({
      where: { id: recipeId, ownerUserId: userId },
      select: { id: true, title: true },
    });
    if (!existing) throw new NotFoundException('Recipe not found');

    await this.#prisma.$transaction(async tx => {
      await tx.mealPlanEntry.updateMany({
        where: { recipeId, userId },
        data: { customLabel: existing.title },
      });

      await tx.recipe.delete({
        where: { id: recipeId },
      });
    });
  }

  #toNullablePrismaJson(value: unknown): Prisma.NullableJsonNullValueInput | Prisma.InputJsonValue {
    return value === null ? Prisma.DbNull : toPrismaJson(value);
  }

  #assertPrivateImportedInvariant(sourceType: RecipeOriginType, isPublic: boolean): void {
    if (sourceType === 'imported' && isPublic) {
      throw new BadRequestException({
        code: RECIPE_ERROR_CODES.IMPORTED_RECIPE_PRIVATE,
        message: 'Imported recipes are strictly private and cannot be published',
      });
    }
  }

  #assertStepIngredientReferences(
    ingredients: readonly Pick<RecipeIngredient, 'id'>[],
    steps: readonly Pick<RecipeMicroStep, 'id' | 'ingredientIds'>[]
  ): void {
    const ingredientIds = new Set(ingredients.map(item => item.id));
    for (const step of steps) {
      for (const ingredientId of step.ingredientIds) {
        if (!ingredientIds.has(ingredientId)) {
          throw new BadRequestException({
            code: RECIPE_ERROR_CODES.STEP_INGREDIENT_MISSING,
            message: `Step "${step.id}" references missing ingredientId "${ingredientId}"`,
          });
        }
      }
    }
  }

  #resolveValidatedUpdateMacros(
    existing: RecipeRecord,
    input: UpdateRecipeInput
  ): RecipeResponse['cachedPerPortionMacros'] {
    const nextSourceType = input.sourceType ?? ORIGIN_TYPE_TO_CONTRACT[existing.sourceType];
    const nextIsPublic = input.isPublic ?? existing.isPublic;
    this.#assertPrivateImportedInvariant(nextSourceType, nextIsPublic);

    const nextActiveTime = input.activeTimeMinutes ?? existing.activeTimeMinutes;
    const nextTotalTime = input.totalTimeMinutes ?? existing.totalTimeMinutes;
    if (nextTotalTime < nextActiveTime) {
      throw new BadRequestException({
        code: RECIPE_ERROR_CODES.TOTAL_TIME_BELOW_ACTIVE,
        message: 'totalTimeMinutes cannot be less than activeTimeMinutes',
      });
    }

    const nextIngredients = input.ingredients ?? parseRecipeIngredientsJson(existing.ingredients);
    const nextSteps = input.steps ?? parseRecipeStepsJson(existing.steps);
    if (input.ingredients !== undefined || input.steps !== undefined) {
      this.#assertStepIngredientReferences(nextIngredients, nextSteps);
    }

    const nextOverride =
      input.perPortionMacrosOverride === undefined
        ? parseOptionalMacrosJson(existing.perPortionMacrosOverride)
        : input.perPortionMacrosOverride;
    const nextBaseServings = input.baseServings ?? existing.baseServings;
    return nextOverride ?? calculateRecipePerPortionMacros(nextIngredients, nextBaseServings);
  }

  #buildRecipeMetadataUpdate(input: UpdateRecipeInput): Prisma.RecipeUpdateInput {
    return {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.sourceType !== undefined ? { sourceType: CONTRACT_TO_ORIGIN_TYPE[input.sourceType] } : {}),
      ...(input.sourceUrl !== undefined ? { sourceUrl: input.sourceUrl } : {}),
      ...(input.sourceAuthor !== undefined ? { sourceAuthor: input.sourceAuthor } : {}),
      ...(input.sourceAuthorUrl !== undefined ? { sourceAuthorUrl: input.sourceAuthorUrl } : {}),
      ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
      ...(input.defaultSlots !== undefined
        ? { defaultSlots: input.defaultSlots.map(item => CONTRACT_TO_MEAL_SLOT[item]) }
        : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
    };
  }

  #buildRecipeUpdateData(
    input: UpdateRecipeInput,
    cachedMacros: RecipeResponse['cachedPerPortionMacros']
  ): Prisma.RecipeUpdateInput {
    return {
      ...this.#buildRecipeMetadataUpdate(input),
      ...(input.activeTimeMinutes !== undefined ? { activeTimeMinutes: input.activeTimeMinutes } : {}),
      ...(input.totalTimeMinutes !== undefined ? { totalTimeMinutes: input.totalTimeMinutes } : {}),
      ...(input.baseServings !== undefined ? { baseServings: input.baseServings } : {}),
      ...(input.equipment !== undefined
        ? { equipment: input.equipment.map(item => CONTRACT_TO_EQUIPMENT_TYPE[item]) }
        : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
      ...(input.unitConversions !== undefined ? { unitConversions: toPrismaJson(input.unitConversions) } : {}),
      ...(input.ingredients !== undefined ? { ingredients: toPrismaJson(input.ingredients) } : {}),
      ...(input.steps !== undefined ? { steps: toPrismaJson(input.steps) } : {}),
      ...(input.perPortionMacrosOverride !== undefined
        ? { perPortionMacrosOverride: this.#toNullablePrismaJson(input.perPortionMacrosOverride) }
        : {}),
      cachedPerPortionMacros: this.#toNullablePrismaJson(cachedMacros),
    };
  }

  #matchesQueryFilters(recipe: RecipeResponse, query: RecipeListQuery): boolean {
    if (query.tag) {
      const normalizedTag = query.tag.toLowerCase();
      const hasTag = recipe.tags.some(tag => tag.toLowerCase() === normalizedTag);
      if (!hasTag) return false;
    }

    if (query.search) {
      const term = query.search.toLowerCase();
      const titleMatches = recipe.title.toLowerCase().includes(term);
      const tagMatches = recipe.tags.some(tag => tag.toLowerCase().includes(term));
      const ingredientMatches = recipe.ingredients.some(ing => ing.customName?.toLowerCase().includes(term) ?? false);
      if (!titleMatches && !tagMatches && !ingredientMatches) return false;
    }

    return true;
  }

  /**
   * Write-time Pantry Staple seeding: idempotently creates the caller's Household staples
   * for `isStaple` ingredients, matching existing rows by `productId` first, then trimmed
   * lowercase name. Runs only on recipe writes (never on Shopping List reads), so staples
   * a Member deleted stay deleted; existing rows are never overwritten.
   */
  async #seedPantryStaples(userId: string, ingredients: readonly RecipeIngredient[]): Promise<void> {
    const staples = ingredients.filter(ingredient => ingredient.isStaple);
    if (staples.length === 0) return;

    const householdId = await resolveActiveHouseholdId(this.#prisma, userId);
    if (!householdId) return;

    const productNames = await this.#resolveSeedProductNames(userId, staples);
    const candidates = this.#stapleSeedCandidates(staples, productNames);
    const existing = await this.#prisma.pantryStaple.findMany({
      where: { householdId },
      select: { name: true, productId: true },
    });
    await this.#createMissingStaples(householdId, candidates, existing);
  }

  /** Product names for staple ingredients, resolved among the caller's own and catalog Products only. */
  async #resolveSeedProductNames(
    userId: string,
    staples: readonly RecipeIngredient[]
  ): Promise<ReadonlyMap<string, string>> {
    const productIds = [
      ...new Set(staples.map(ingredient => ingredient.productId).filter((id): id is string => id !== undefined)),
    ];
    if (productIds.length === 0) return new Map();

    const products = await this.#prisma.product.findMany({
      where: { id: { in: productIds }, OR: [{ ownerUserId: userId }, { ownerUserId: null }] },
      select: { id: true, name: true },
    });
    return new Map(products.map(product => [product.id, product.name]));
  }

  #stapleSeedCandidates(
    staples: readonly RecipeIngredient[],
    productNames: ReadonlyMap<string, string>
  ): PantryStapleSeed[] {
    return staples.flatMap(ingredient => {
      const resolvedName = ingredient.productId ? productNames.get(ingredient.productId) : undefined;
      const name = ingredient.customName ?? resolvedName;
      if (!name) return [];
      return [
        {
          productId: ingredient.productId && productNames.has(ingredient.productId) ? ingredient.productId : undefined,
          name,
          aisle: CONTRACT_TO_SUPERMARKET_AISLE[ingredient.aisle],
        },
      ];
    });
  }

  async #createMissingStaples(
    householdId: string,
    candidates: readonly PantryStapleSeed[],
    existing: readonly { name: string; productId: string | null }[]
  ): Promise<void> {
    const seenNames = new Set(existing.map(staple => staple.name.trim().toLowerCase()));
    const seenProductIds = new Set(existing.map(staple => staple.productId).filter((id): id is string => id !== null));

    for (const candidate of candidates) {
      if (candidate.productId && seenProductIds.has(candidate.productId)) continue;
      const nameKey = candidate.name.trim().toLowerCase();
      if (seenNames.has(nameKey)) continue;
      seenNames.add(nameKey);
      if (candidate.productId) seenProductIds.add(candidate.productId);

      await this.#prisma.pantryStaple.create({
        data: {
          householdId,
          name: candidate.name,
          aisle: candidate.aisle,
          productId: candidate.productId ?? null,
        },
      });
    }
  }
}

interface PantryStapleSeed {
  productId?: string;
  name: string;
  aisle: SupermarketAisle;
}
