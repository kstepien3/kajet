import { z } from 'zod';

import {
  type EquipmentType as ContractEquipmentType,
  type MealSlot as ContractMealSlot,
  type RecipeOriginType as ContractRecipeOriginType,
  EquipmentTypeSchema,
  MacroProfileSchema,
  MealSlotSchema,
  type RecipeIngredient,
  RecipeIngredientSchema,
  type RecipeMicroStep,
  RecipeMicroStepSchema,
  RecipeOriginTypeSchema,
  type RecipeResponse,
  UnitConversionsSchema,
} from '@kajet/shared-contracts';

import { EquipmentType, MealSlot, Prisma, RecipeOriginType } from '../../generated/prisma/client';

const RecipeIngredientsArraySchema = z.array(RecipeIngredientSchema);
const RecipeMicroStepsArraySchema = z.array(RecipeMicroStepSchema);

export const RECIPE_SELECT = {
  id: true,
  ownerUserId: true,
  householdId: true,
  title: true,
  sourceType: true,
  sourceUrl: true,
  sourceAuthor: true,
  sourceAuthorUrl: true,
  isPublic: true,
  defaultSlots: true,
  imageUrl: true,
  tags: true,
  activeTimeMinutes: true,
  totalTimeMinutes: true,
  baseServings: true,
  equipment: true,
  note: true,
  unitConversions: true,
  ingredients: true,
  steps: true,
  perPortionMacrosOverride: true,
  cachedPerPortionMacros: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.RecipeSelect;

export type RecipeRecord = Prisma.RecipeGetPayload<{ select: typeof RECIPE_SELECT }>;

export const CONTRACT_TO_ORIGIN_TYPE: Record<ContractRecipeOriginType, RecipeOriginType> = RecipeOriginType;

export const ORIGIN_TYPE_TO_CONTRACT: Record<RecipeOriginType, ContractRecipeOriginType> = RecipeOriginTypeSchema.enum;

export const CONTRACT_TO_EQUIPMENT_TYPE: Record<ContractEquipmentType, EquipmentType> = EquipmentType;

export const EQUIPMENT_TYPE_TO_CONTRACT: Record<EquipmentType, ContractEquipmentType> = EquipmentTypeSchema.enum;

export const CONTRACT_TO_MEAL_SLOT: Record<ContractMealSlot, MealSlot> = MealSlot;

export const MEAL_SLOT_TO_CONTRACT: Record<MealSlot, ContractMealSlot> = MealSlotSchema.enum;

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
    sourceAuthor: record.sourceAuthor,
    sourceAuthorUrl: record.sourceAuthorUrl,
    isPublic: record.isPublic,
    defaultSlots: record.defaultSlots.map(item => MEAL_SLOT_TO_CONTRACT[item]),
    imageUrl: record.imageUrl,
    tags: record.tags,
    activeTimeMinutes: record.activeTimeMinutes,
    totalTimeMinutes: record.totalTimeMinutes,
    baseServings: record.baseServings,
    equipment: record.equipment.map(item => EQUIPMENT_TYPE_TO_CONTRACT[item]),
    note: record.note,
    unitConversions: UnitConversionsSchema.parse(record.unitConversions),
    ingredients: parseRecipeIngredientsJson(record.ingredients),
    steps: parseRecipeStepsJson(record.steps),
    perPortionMacrosOverride: parseOptionalMacrosJson(record.perPortionMacrosOverride),
    cachedPerPortionMacros: parseOptionalMacrosJson(record.cachedPerPortionMacros),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
