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
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { Prisma } from '../../generated/prisma/client';
import {
  CONTRACT_TO_EQUIPMENT_TYPE,
  CONTRACT_TO_MEAL_SLOT,
  CONTRACT_TO_ORIGIN_TYPE,
  CONTRACT_TO_SOURCE_PLATFORM,
  mapRecipeToResponse,
  ORIGIN_TYPE_TO_CONTRACT,
  parseOptionalMacrosJson,
  parseRecipeIngredientsJson,
  parseRecipeStepsJson,
  RECIPE_SELECT,
  type RecipeRecord,
} from './recipe.mapper';

function toNullablePrismaJson(value: unknown): Prisma.NullableJsonNullValueInput | Prisma.InputJsonValue {
  return value === null ? Prisma.DbNull : toPrismaJson(value);
}

function assertPrivateImportedInvariant(sourceType: RecipeOriginType, isPublic: boolean): void {
  if (sourceType === 'imported' && isPublic) {
    throw new BadRequestException('Imported recipes are strictly private and cannot be published');
  }
}

function assertStepIngredientReferences(
  ingredients: readonly Pick<RecipeIngredient, 'id'>[],
  steps: readonly Pick<RecipeMicroStep, 'id' | 'ingredientIds'>[]
): void {
  const ingredientIds = new Set(ingredients.map(item => item.id));
  for (const step of steps) {
    for (const ingredientId of step.ingredientIds) {
      if (!ingredientIds.has(ingredientId)) {
        throw new BadRequestException(`Step "${step.id}" references missing ingredientId "${ingredientId}"`);
      }
    }
  }
}

function resolveValidatedUpdateMacros(
  existing: RecipeRecord,
  input: UpdateRecipeInput
): RecipeResponse['cachedPerPortionMacros'] {
  const nextSourceType = input.sourceType ?? ORIGIN_TYPE_TO_CONTRACT[existing.sourceType];
  const nextIsPublic = input.isPublic ?? existing.isPublic;
  assertPrivateImportedInvariant(nextSourceType, nextIsPublic);

  const nextActiveTime = input.activeTimeMinutes ?? existing.activeTimeMinutes;
  const nextTotalTime = input.totalTimeMinutes ?? existing.totalTimeMinutes;
  if (nextTotalTime < nextActiveTime) {
    throw new BadRequestException('totalTimeMinutes cannot be less than activeTimeMinutes');
  }

  const nextIngredients = input.ingredients ?? parseRecipeIngredientsJson(existing.ingredients);
  const nextSteps = input.steps ?? parseRecipeStepsJson(existing.steps);
  if (input.ingredients !== undefined || input.steps !== undefined) {
    assertStepIngredientReferences(nextIngredients, nextSteps);
  }

  const nextOverride =
    input.perPortionMacrosOverride === undefined
      ? parseOptionalMacrosJson(existing.perPortionMacrosOverride)
      : input.perPortionMacrosOverride;
  const nextBaseServings = input.baseServings ?? existing.baseServings;
  return nextOverride ?? calculateRecipePerPortionMacros(nextIngredients, nextBaseServings);
}

function buildRecipeMetadataUpdate(input: UpdateRecipeInput): Prisma.RecipeUpdateInput {
  return {
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.sourceType !== undefined ? { sourceType: CONTRACT_TO_ORIGIN_TYPE[input.sourceType] } : {}),
    ...(input.sourceUrl !== undefined ? { sourceUrl: input.sourceUrl } : {}),
    ...(input.sourcePlatform !== undefined
      ? { sourcePlatform: input.sourcePlatform === null ? null : CONTRACT_TO_SOURCE_PLATFORM[input.sourcePlatform] }
      : {}),
    ...(input.sourceName !== undefined ? { sourceName: input.sourceName } : {}),
    ...(input.sourceAuthor !== undefined ? { sourceAuthor: input.sourceAuthor } : {}),
    ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
    ...(input.defaultSlot !== undefined
      ? { defaultSlot: input.defaultSlot === null ? null : CONTRACT_TO_MEAL_SLOT[input.defaultSlot] }
      : {}),
    ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
    ...(input.emoji !== undefined ? { emoji: input.emoji } : {}),
    ...(input.bgTint !== undefined ? { bgTint: input.bgTint } : {}),
    ...(input.tags !== undefined ? { tags: input.tags } : {}),
  };
}

function buildRecipeUpdateData(
  input: UpdateRecipeInput,
  cachedMacros: RecipeResponse['cachedPerPortionMacros']
): Prisma.RecipeUpdateInput {
  return {
    ...buildRecipeMetadataUpdate(input),
    ...(input.activeTimeMinutes !== undefined ? { activeTimeMinutes: input.activeTimeMinutes } : {}),
    ...(input.totalTimeMinutes !== undefined ? { totalTimeMinutes: input.totalTimeMinutes } : {}),
    ...(input.baseServings !== undefined ? { baseServings: input.baseServings } : {}),
    ...(input.equipment !== undefined
      ? { equipment: input.equipment.map(item => CONTRACT_TO_EQUIPMENT_TYPE[item]) }
      : {}),
    ...(input.familyNote !== undefined ? { familyNote: input.familyNote } : {}),
    ...(input.unitConversions !== undefined ? { unitConversions: toPrismaJson(input.unitConversions) } : {}),
    ...(input.ingredients !== undefined ? { ingredients: toPrismaJson(input.ingredients) } : {}),
    ...(input.steps !== undefined ? { steps: toPrismaJson(input.steps) } : {}),
    ...(input.perPortionMacrosOverride !== undefined
      ? { perPortionMacrosOverride: toNullablePrismaJson(input.perPortionMacrosOverride) }
      : {}),
    cachedPerPortionMacros: toNullablePrismaJson(cachedMacros),
  };
}

function matchesQueryFilters(recipe: RecipeResponse, query: RecipeListQuery): boolean {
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
        ...(query.slot !== undefined ? { defaultSlot: CONTRACT_TO_MEAL_SLOT[query.slot] } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      select: RECIPE_SELECT,
    });

    const recipes = records.map(mapRecipeToResponse);
    if (!query.search && !query.tag) return recipes;
    return recipes.filter(recipe => matchesQueryFilters(recipe, query));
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
    assertPrivateImportedInvariant(input.sourceType, input.isPublic);

    const cachedMacros =
      input.perPortionMacrosOverride ?? calculateRecipePerPortionMacros(input.ingredients, input.baseServings);

    const created = await this.#prisma.recipe.create({
      data: {
        ownerUserId: userId,
        title: input.title,
        sourceType: CONTRACT_TO_ORIGIN_TYPE[input.sourceType],
        sourceUrl: input.sourceUrl ?? null,
        sourcePlatform: input.sourcePlatform ? CONTRACT_TO_SOURCE_PLATFORM[input.sourcePlatform] : null,
        sourceName: input.sourceName ?? null,
        sourceAuthor: input.sourceAuthor ?? null,
        isPublic: input.isPublic,
        defaultSlot: input.defaultSlot ? CONTRACT_TO_MEAL_SLOT[input.defaultSlot] : null,
        imageUrl: input.imageUrl ?? null,
        emoji: input.emoji ?? null,
        bgTint: input.bgTint ?? null,
        tags: input.tags,
        activeTimeMinutes: input.activeTimeMinutes,
        totalTimeMinutes: input.totalTimeMinutes,
        baseServings: input.baseServings,
        equipment: input.equipment.map(item => CONTRACT_TO_EQUIPMENT_TYPE[item]),
        familyNote: input.familyNote ?? null,
        unitConversions: toPrismaJson(input.unitConversions),
        ingredients: toPrismaJson(input.ingredients),
        steps: toPrismaJson(input.steps),
        perPortionMacrosOverride:
          input.perPortionMacrosOverride !== undefined ? toPrismaJson(input.perPortionMacrosOverride) : Prisma.DbNull,
        cachedPerPortionMacros: toNullablePrismaJson(cachedMacros),
      },
      select: RECIPE_SELECT,
    });

    return mapRecipeToResponse(created);
  }

  async update(userId: string, recipeId: string, input: UpdateRecipeInput): Promise<RecipeResponse> {
    const existing = await this.#prisma.recipe.findFirst({
      where: { id: recipeId, ownerUserId: userId },
      select: RECIPE_SELECT,
    });
    if (!existing) throw new NotFoundException('Recipe not found');

    const cachedMacros = resolveValidatedUpdateMacros(existing, input);
    const data = buildRecipeUpdateData(input, cachedMacros);

    const updated = await this.#prisma.recipe.update({
      where: { id: recipeId },
      data,
      select: RECIPE_SELECT,
    });

    return mapRecipeToResponse(updated);
  }

  async delete(userId: string, recipeId: string): Promise<void> {
    const existing = await this.#prisma.recipe.findFirst({
      where: { id: recipeId, ownerUserId: userId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Recipe not found');

    await this.#prisma.recipe.delete({
      where: { id: recipeId },
    });
  }
}
