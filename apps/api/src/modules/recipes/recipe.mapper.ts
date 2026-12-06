import {
  type EquipmentType as ContractEquipmentType,
  MacroProfileSchema,
  type MealSlot as ContractMealSlot,
  type RecipeIngredient,
  RecipeIngredientSchema,
  type RecipeMicroStep,
  RecipeMicroStepSchema,
  type RecipeOriginType as ContractRecipeOriginType,
  type RecipeResponse,
  type RecipeSourcePlatform as ContractRecipeSourcePlatform,
  UnitConversionsSchema,
} from '@kajet/shared-contracts';
import { z } from 'zod';

import { EquipmentType, MealSlot, Prisma, RecipeOriginType, RecipeSourcePlatform } from '../../generated/prisma/client';

const RecipeIngredientsArraySchema = z.array(RecipeIngredientSchema);
const RecipeMicroStepsArraySchema = z.array(RecipeMicroStepSchema);

export const RECIPE_SELECT = {
  id: true,
  ownerUserId: true,
  householdId: true,
  title: true,
  sourceType: true,
  sourceUrl: true,
  sourcePlatform: true,
  sourceName: true,
  sourceAuthor: true,
  isPublic: true,
  defaultSlot: true,
  imageUrl: true,
  emoji: true,
  bgTint: true,
  tags: true,
  activeTimeMinutes: true,
  totalTimeMinutes: true,
  baseServings: true,
  equipment: true,
  familyNote: true,
  unitConversions: true,
  ingredients: true,
  steps: true,
  perPortionMacrosOverride: true,
  cachedPerPortionMacros: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.RecipeSelect;

export type RecipeRecord = Prisma.RecipeGetPayload<{ select: typeof RECIPE_SELECT }>;

export const CONTRACT_TO_ORIGIN_TYPE: Record<ContractRecipeOriginType, RecipeOriginType> = {
  original: RecipeOriginType.original,
  imported: RecipeOriginType.imported,
};

export const ORIGIN_TYPE_TO_CONTRACT: Record<RecipeOriginType, ContractRecipeOriginType> = {
  [RecipeOriginType.original]: 'original',
  [RecipeOriginType.imported]: 'imported',
};

export const CONTRACT_TO_EQUIPMENT_TYPE: Record<ContractEquipmentType, EquipmentType> = {
  pan: EquipmentType.pan,
  pot: EquipmentType.pot,
  oven: EquipmentType.oven,
  blender: EquipmentType.blender,
  baking_sheet: EquipmentType.baking_sheet,
  air_fryer: EquipmentType.air_fryer,
  food_processor: EquipmentType.food_processor,
  knife_board: EquipmentType.knife_board,
  bowl: EquipmentType.bowl,
};

export const EQUIPMENT_TYPE_TO_CONTRACT: Record<EquipmentType, ContractEquipmentType> = {
  [EquipmentType.pan]: 'pan',
  [EquipmentType.pot]: 'pot',
  [EquipmentType.oven]: 'oven',
  [EquipmentType.blender]: 'blender',
  [EquipmentType.baking_sheet]: 'baking_sheet',
  [EquipmentType.air_fryer]: 'air_fryer',
  [EquipmentType.food_processor]: 'food_processor',
  [EquipmentType.knife_board]: 'knife_board',
  [EquipmentType.bowl]: 'bowl',
};

export const CONTRACT_TO_SOURCE_PLATFORM: Record<ContractRecipeSourcePlatform, RecipeSourcePlatform> = {
  blog: RecipeSourcePlatform.blog,
  youtube: RecipeSourcePlatform.youtube,
  pdf: RecipeSourcePlatform.pdf,
  instagram: RecipeSourcePlatform.instagram,
  other: RecipeSourcePlatform.other,
};

export const SOURCE_PLATFORM_TO_CONTRACT: Record<RecipeSourcePlatform, ContractRecipeSourcePlatform> = {
  [RecipeSourcePlatform.blog]: 'blog',
  [RecipeSourcePlatform.youtube]: 'youtube',
  [RecipeSourcePlatform.pdf]: 'pdf',
  [RecipeSourcePlatform.instagram]: 'instagram',
  [RecipeSourcePlatform.other]: 'other',
};

export const CONTRACT_TO_MEAL_SLOT: Record<ContractMealSlot, MealSlot> = {
  breakfast: MealSlot.breakfast,
  lunch_dinner: MealSlot.lunch_dinner,
  supper: MealSlot.supper,
  snack_other: MealSlot.snack_other,
};

export const MEAL_SLOT_TO_CONTRACT: Record<MealSlot, ContractMealSlot> = {
  [MealSlot.breakfast]: 'breakfast',
  [MealSlot.lunch_dinner]: 'lunch_dinner',
  [MealSlot.supper]: 'supper',
  [MealSlot.snack_other]: 'snack_other',
};

export function parseRecipeIngredientsJson(value: Prisma.JsonValue): RecipeIngredient[] {
  return RecipeIngredientsArraySchema.parse(value);
}

export function parseRecipeStepsJson(value: Prisma.JsonValue): RecipeMicroStep[] {
  return RecipeMicroStepsArraySchema.parse(value);
}

export function parseOptionalMacrosJson(value: Prisma.JsonValue | null): RecipeResponse['perPortionMacrosOverride'] {
  return value === null ? null : MacroProfileSchema.parse(value);
}

/** Maps a persisted Prisma `Recipe` record to a Zod-validated `RecipeResponse` DTO. */
export function mapRecipeToResponse(record: RecipeRecord): RecipeResponse {
  return {
    id: record.id,
    ownerUserId: record.ownerUserId,
    householdId: record.householdId,
    title: record.title,
    sourceType: ORIGIN_TYPE_TO_CONTRACT[record.sourceType],
    sourceUrl: record.sourceUrl,
    sourcePlatform: record.sourcePlatform ? SOURCE_PLATFORM_TO_CONTRACT[record.sourcePlatform] : null,
    sourceName: record.sourceName,
    sourceAuthor: record.sourceAuthor,
    isPublic: record.isPublic,
    defaultSlot: record.defaultSlot ? MEAL_SLOT_TO_CONTRACT[record.defaultSlot] : null,
    imageUrl: record.imageUrl,
    emoji: record.emoji,
    bgTint: record.bgTint,
    tags: record.tags,
    activeTimeMinutes: record.activeTimeMinutes,
    totalTimeMinutes: record.totalTimeMinutes,
    baseServings: record.baseServings,
    equipment: record.equipment.map(item => EQUIPMENT_TYPE_TO_CONTRACT[item]),
    familyNote: record.familyNote,
    unitConversions: UnitConversionsSchema.parse(record.unitConversions),
    ingredients: parseRecipeIngredientsJson(record.ingredients),
    steps: parseRecipeStepsJson(record.steps),
    perPortionMacrosOverride: parseOptionalMacrosJson(record.perPortionMacrosOverride),
    cachedPerPortionMacros: parseOptionalMacrosJson(record.cachedPerPortionMacros),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
