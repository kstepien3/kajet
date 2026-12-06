import {
  type CreateRecipeInput,
  CreateRecipeSchema,
  type EquipmentType,
  type IngredientUnit,
  type MacroProfile,
  type MealSlot,
  type RecipeIngredient,
  type RecipeMicroStep,
  type RecipeOriginType,
  type RecipeResponse,
  type SupermarketAisle,
  type UpdateRecipeInput,
} from '@kajet/shared-contracts';
import { z } from 'zod';

export interface RecipeIngredientFormRow {
  readonly id: string;
  readonly productId: string;
  readonly customName: string;
  readonly quantity: number | null;
  readonly unit: IngredientUnit;
  readonly aisle: SupermarketAisle;
  readonly optional: boolean;
  readonly isStaple: boolean;
  readonly macrosPer100?: MacroProfile;
  readonly notes: string;
}

export interface RecipeStepFormRow {
  readonly id: string;
  readonly order: number;
  readonly label: string;
  readonly instruction: string;
  readonly timerDuration: string;
  readonly isBackground: boolean;
  readonly dependsOnStepId: string;
  readonly ingredientIds: readonly string[];
}

export interface RecipeUnitConversionsForm {
  readonly yieldLabel: string;
  readonly piecesPerPortion: number | null;
  readonly gramsPerPortion: number | null;
  readonly gramsPerPiece: number | null;
  readonly mlPerPortion: number | null;
}

export interface RecipeMacrosForm {
  readonly kcal: number | null;
  readonly proteinG: number | null;
  readonly carbsG: number | null;
  readonly fatG: number | null;
}

export interface RecipeFormModel {
  readonly title: string;
  readonly sourceType: RecipeOriginType;
  readonly sourceUrl: string;
  readonly sourceAuthor: string;
  readonly sourceAuthorUrl: string;
  readonly isPublic: boolean;
  readonly defaultSlot: MealSlot | '';
  readonly imageUrl: string;
  readonly tags: readonly string[];
  readonly activeTimeMinutes: number | null;
  readonly totalTimeMinutes: number | null;
  readonly baseServings: number | null;
  readonly equipment: readonly EquipmentType[];
  readonly note: string;
  readonly unitConversions: RecipeUnitConversionsForm;
  readonly perPortionMacrosOverride: RecipeMacrosForm;
  readonly ingredients: readonly RecipeIngredientFormRow[];
  readonly steps: readonly RecipeStepFormRow[];
}

let fallbackIdCounter = 0;

export function generateEditorId(prefix: string): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `${prefix}-${uuid.slice(0, 8)}`;
  fallbackIdCounter += 1;
  return `${prefix}-${Date.now()}-${fallbackIdCounter}`;
}

export function createDefaultIngredientRow(): RecipeIngredientFormRow {
  return {
    id: generateEditorId('ing'),
    productId: '',
    customName: '',
    quantity: 100,
    unit: 'g',
    aisle: 'other',
    optional: false,
    isStaple: false,
    notes: '',
  };
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function secondsToTimeInput(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds <= 0) return '';
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(secs)}`;
}

export function timeInputToSeconds(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parts = trimmed.split(':').map(Number);
  if (parts.some(part => !Number.isFinite(part) || part < 0)) return undefined;

  let total: number;
  if (parts.length === 2) {
    total = (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60;
  } else if (parts.length === 3) {
    total = (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0);
  } else {
    return undefined;
  }

  return total > 0 ? Math.round(total) : undefined;
}

export function createDefaultStepRow(order: number): RecipeStepFormRow {
  return {
    id: generateEditorId('step'),
    order,
    label: '',
    instruction: '',
    timerDuration: '',
    isBackground: false,
    dependsOnStepId: '',
    ingredientIds: [],
  };
}

export function createEmptyRecipeFormModel(): RecipeFormModel {
  return {
    title: '',
    sourceType: 'original',
    sourceUrl: '',
    sourceAuthor: '',
    sourceAuthorUrl: '',
    isPublic: false,
    defaultSlot: '',
    imageUrl: '',
    tags: [],
    activeTimeMinutes: 15,
    totalTimeMinutes: 30,
    baseServings: 2,
    equipment: [],
    note: '',
    unitConversions: {
      yieldLabel: '',
      piecesPerPortion: null,
      gramsPerPortion: null,
      gramsPerPiece: null,
      mlPerPortion: null,
    },
    perPortionMacrosOverride: {
      kcal: null,
      proteinG: null,
      carbsG: null,
      fatG: null,
    },
    ingredients: [createDefaultIngredientRow()],
    steps: [createDefaultStepRow(0)],
  };
}

function mapUnitConversionsToForm(conv: RecipeResponse['unitConversions']): RecipeUnitConversionsForm {
  return {
    yieldLabel: conv.yieldLabel ?? '',
    piecesPerPortion: conv.piecesPerPortion ?? null,
    gramsPerPortion: conv.gramsPerPortion ?? null,
    gramsPerPiece: conv.gramsPerPiece ?? null,
    mlPerPortion: conv.mlPerPortion ?? null,
  };
}

function mapMacrosToForm(macros: RecipeResponse['perPortionMacrosOverride']): RecipeMacrosForm {
  return {
    kcal: macros?.kcal ?? null,
    proteinG: macros?.proteinG ?? null,
    carbsG: macros?.carbsG ?? null,
    fatG: macros?.fatG ?? null,
  };
}

function mapIngredientToForm(ing: RecipeIngredient): RecipeIngredientFormRow {
  return {
    id: ing.id,
    productId: ing.productId ?? '',
    customName: ing.customName ?? '',
    quantity: ing.quantity,
    unit: ing.unit,
    aisle: ing.aisle,
    optional: ing.optional,
    isStaple: ing.isStaple,
    macrosPer100: ing.macrosPer100,
    notes: ing.notes ?? '',
  };
}

function mapStepToForm(step: RecipeMicroStep, index: number): RecipeStepFormRow {
  return {
    id: step.id,
    order: index,
    label: step.label ?? '',
    instruction: step.instruction,
    timerDuration: secondsToTimeInput(step.timerSeconds),
    isBackground: step.isBackground,
    dependsOnStepId: step.dependsOnStepId ?? '',
    ingredientIds: [...step.ingredientIds],
  };
}

export function recipeResponseToFormModel(recipe: RecipeResponse): RecipeFormModel {
  const orderedSteps = [...recipe.steps].sort((a, b) => a.order - b.order);

  return {
    title: recipe.title,
    sourceType: recipe.sourceType,
    sourceUrl: recipe.sourceUrl ?? '',
    sourceAuthor: recipe.sourceAuthor ?? '',
    sourceAuthorUrl: recipe.sourceAuthorUrl ?? '',
    isPublic: recipe.sourceType === 'imported' ? false : recipe.isPublic,
    defaultSlot: recipe.defaultSlot ?? '',
    imageUrl: recipe.imageUrl ?? '',
    tags: [...recipe.tags],
    activeTimeMinutes: recipe.activeTimeMinutes,
    totalTimeMinutes: recipe.totalTimeMinutes,
    baseServings: recipe.baseServings,
    equipment: [...recipe.equipment],
    note: recipe.note ?? '',
    unitConversions: mapUnitConversionsToForm(recipe.unitConversions),
    perPortionMacrosOverride: mapMacrosToForm(recipe.perPortionMacrosOverride),
    ingredients: recipe.ingredients.map(mapIngredientToForm),
    steps: orderedSteps.map(mapStepToForm),
  };
}

function optionalTrimmed(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function hasAnyMacroValue(macros: RecipeMacrosForm): boolean {
  return macros.kcal !== null || macros.proteinG !== null || macros.carbsG !== null || macros.fatG !== null;
}

function normalizeUnitConversions(conv: RecipeUnitConversionsForm): CreateRecipeInput['unitConversions'] {
  const yieldLabel = optionalTrimmed(conv.yieldLabel);
  const piecesPerPortion = conv.piecesPerPortion ?? undefined;
  const gramsPerPortion = conv.gramsPerPortion ?? undefined;
  const gramsPerPiece = conv.gramsPerPiece ?? undefined;
  const mlPerPortion = conv.mlPerPortion ?? undefined;

  return {
    ...(yieldLabel ? { yieldLabel } : {}),
    ...(piecesPerPortion !== undefined ? { piecesPerPortion } : {}),
    ...(gramsPerPortion !== undefined ? { gramsPerPortion } : {}),
    ...(gramsPerPiece !== undefined ? { gramsPerPiece } : {}),
    ...(mlPerPortion !== undefined ? { mlPerPortion } : {}),
  };
}

function normalizeIngredientForValidation(row: RecipeIngredientFormRow): unknown {
  const trimmedName = row.customName.trim();
  const productId = optionalTrimmed(row.productId);
  const notes = optionalTrimmed(row.notes);
  return {
    id: row.id,
    ...(productId ? { productId } : {}),
    // Preserve empty string when no productId exists so Zod flags `customName` as required.
    ...(!productId || trimmedName.length > 0 ? { customName: trimmedName } : {}),
    quantity: row.quantity,
    unit: row.unit,
    aisle: row.aisle,
    optional: row.optional,
    isStaple: row.isStaple,
    ...(row.macrosPer100 ? { macrosPer100: row.macrosPer100 } : {}),
    ...(notes ? { notes } : {}),
  };
}

function normalizeStepForValidation(row: RecipeStepFormRow, index: number): unknown {
  const label = optionalTrimmed(row.label);
  const dependsOnStepId = optionalTrimmed(row.dependsOnStepId);
  const timerSeconds = timeInputToSeconds(row.timerDuration);
  return {
    id: row.id,
    order: index,
    ...(label ? { label } : {}),
    instruction: row.instruction,
    ...(timerSeconds !== undefined ? { timerSeconds } : {}),
    isBackground: row.isBackground,
    ...(dependsOnStepId ? { dependsOnStepId } : {}),
    ingredientIds: [...row.ingredientIds],
  };
}

/**
 * Converts UI form state (which holds `''` / `null` for blank optional inputs)
 * into a shape compatible with `@kajet/shared-contracts` `CreateRecipeSchema`.
 */
export function toValidatableCreateInput(model: RecipeFormModel, includeMacros: boolean): unknown {
  const isImported = model.sourceType === 'imported';
  const macrosActive = includeMacros && hasAnyMacroValue(model.perPortionMacrosOverride);
  const sourceUrl = isImported ? optionalTrimmed(model.sourceUrl) : undefined;
  const sourceAuthor = optionalTrimmed(model.sourceAuthor);
  const sourceAuthorUrl = isImported ? optionalTrimmed(model.sourceAuthorUrl) : undefined;
  const imageUrl = optionalTrimmed(model.imageUrl);
  const note = optionalTrimmed(model.note);

  return {
    title: model.title,
    sourceType: model.sourceType,
    isPublic: isImported ? false : model.isPublic,
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(sourceAuthor ? { sourceAuthor } : {}),
    ...(sourceAuthorUrl ? { sourceAuthorUrl } : {}),
    ...(model.defaultSlot ? { defaultSlot: model.defaultSlot } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    tags: [...model.tags],
    activeTimeMinutes: model.activeTimeMinutes,
    totalTimeMinutes: model.totalTimeMinutes,
    baseServings: model.baseServings,
    equipment: [...model.equipment],
    ...(note ? { note } : {}),
    unitConversions: normalizeUnitConversions(model.unitConversions),
    ...(macrosActive ? { perPortionMacrosOverride: model.perPortionMacrosOverride } : {}),
    ingredients: model.ingredients.map(normalizeIngredientForValidation),
    steps: model.steps.map(normalizeStepForValidation),
  };
}

export function createRecipeFormSchema(includeMacros: () => boolean): z.ZodType<CreateRecipeInput, RecipeFormModel> {
  return z.preprocess<unknown, typeof CreateRecipeSchema, RecipeFormModel>(
    model => toValidatableCreateInput(model, includeMacros()),
    CreateRecipeSchema
  );
}

export function toCreateRecipePayload(model: RecipeFormModel, includeMacros: boolean): CreateRecipeInput {
  return CreateRecipeSchema.parse(toValidatableCreateInput(model, includeMacros));
}

export function toUpdateRecipePayload(model: RecipeFormModel, includeMacros: boolean): UpdateRecipeInput {
  const created = toCreateRecipePayload(model, includeMacros);
  const isImported = created.sourceType === 'imported';

  return {
    title: created.title,
    sourceType: created.sourceType,
    isPublic: isImported ? false : created.isPublic,
    sourceUrl: isImported ? (created.sourceUrl ?? null) : null,
    sourceAuthor: created.sourceAuthor ?? null,
    sourceAuthorUrl: isImported ? (created.sourceAuthorUrl ?? null) : null,
    defaultSlot: created.defaultSlot ?? null,
    imageUrl: created.imageUrl ?? null,
    tags: created.tags,
    activeTimeMinutes: created.activeTimeMinutes,
    totalTimeMinutes: created.totalTimeMinutes,
    baseServings: created.baseServings,
    equipment: created.equipment,
    note: created.note ?? null,
    unitConversions: created.unitConversions,
    ingredients: created.ingredients,
    steps: created.steps,
    ...(includeMacros ? { perPortionMacrosOverride: created.perPortionMacrosOverride ?? null } : {}),
  };
}
