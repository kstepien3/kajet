import { z } from 'zod';

import type { PrismaService } from '@core/index';
import {
  calculateCompoundMealMacros,
  calculateRecipeMealMacros,
  macrosPer100gFromPortion,
} from '@kajet/nutrition-engine';
import {
  type CompoundMealComponent,
  CompoundMealComponentSchema,
  type EatUnit as ContractEatUnit,
  EatUnitSchema,
  type MacroProfile,
  MacroProfileSchema,
  type MealPlanEntryKind,
  type MealPlanEntryResponse,
  UnitConversionsSchema,
} from '@kajet/shared-contracts';

import { EatUnit, Prisma } from '../../generated/prisma/client';
import { MEAL_SLOT_TO_CONTRACT } from '../recipes/recipe.mapper';

const CompoundMealComponentsArraySchema = z.array(CompoundMealComponentSchema);

export const MEAL_PLAN_ENTRY_SELECT = {
  id: true,
  userId: true,
  householdId: true,
  planDate: true,
  slot: true,
  recipeId: true,
  cookPortions: true,
  eatPortions: true,
  eatUnit: true,
  eatingOut: true,
  customLabel: true,
  quickMacros: true,
  components: true,
  createdAt: true,
  updatedAt: true,
  recipe: {
    select: {
      cachedPerPortionMacros: true,
      unitConversions: true,
    },
  },
} satisfies Prisma.MealPlanEntrySelect;

export type MealPlanEntryRecord = Prisma.MealPlanEntryGetPayload<{ select: typeof MEAL_PLAN_ENTRY_SELECT }>;

/** Entry select for the Lighter Swap target, enriched with the recipe display fields the response needs. */
export const LIGHTER_TARGET_SELECT = {
  ...MEAL_PLAN_ENTRY_SELECT,
  recipe: {
    select: {
      id: true,
      title: true,
      imageUrl: true,
      totalTimeMinutes: true,
      unitConversions: true,
      cachedPerPortionMacros: true,
    },
  },
} satisfies Prisma.MealPlanEntrySelect;

export type LighterTargetRecord = Prisma.MealPlanEntryGetPayload<{ select: typeof LIGHTER_TARGET_SELECT }>;

export const CONTRACT_TO_EAT_UNIT: Record<ContractEatUnit, EatUnit> = EatUnit;

export const EAT_UNIT_TO_CONTRACT: Record<EatUnit, ContractEatUnit> = EatUnitSchema.enum;

/** The single 404 message for missing or foreign Meal Plan Entries, shared by both meal-plans services. */
export const MEAL_PLAN_ENTRY_NOT_FOUND_MESSAGE = 'Meal plan entry not found';

/** The recipe data a Compound Meal component needs to resolve its per-100g macros. */
export interface ComponentRecipeMacroSource {
  cachedPerPortionMacros: Prisma.JsonValue;
  unitConversions: Prisma.JsonValue;
}

/** Component `recipeId` -> referenced recipe macro data, resolved Member-owned only. */
export type ComponentRecipeMacros = ReadonlyMap<string, ComponentRecipeMacroSource>;

/** Parses a contract `YYYY-MM-DD` plan date into the UTC-midnight `Date` stored by `@db.Date`. */
export function parsePlanDate(value: string): Date {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new RangeError(`Invalid plan date "${value}"`);
  }
  return parsed;
}

/** Formats a `@db.Date` plan date (UTC midnight) back to the contract `YYYY-MM-DD` string. */
export function formatPlanDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** Returns the Monday-Sunday UTC window of the ISO week containing `weekStart`. */
export function isoWeekWindow(weekStart: Date): { start: Date; end: Date } {
  const daysSinceMonday = (weekStart.getUTCDay() + 6) % 7;
  const start = new Date(weekStart.getTime() - daysSinceMonday * 86_400_000);
  const end = new Date(start.getTime() + 6 * 86_400_000);
  return { start, end };
}

/**
 * Derives the entry kind from the populated shape (ADR-0003 strict XOR). The enum stays
 * closed to the three shapes ADR-0003 defines: deleted-recipe history rows (recipeId
 * cleared by `SetNull`, only `customLabel` populated) were recipe entries, so they
 * derive `'recipe'`.
 */
export function deriveEntryKind(record: Pick<MealPlanEntryRecord, 'components' | 'quickMacros'>): MealPlanEntryKind {
  if (Array.isArray(record.components) && record.components.length > 0) return 'compound';
  if (record.quickMacros !== null) return 'quick';
  return 'recipe';
}

function parseQuickMacrosJson(value: Prisma.JsonValue): MealPlanEntryResponse['quickMacros'] {
  return value === null ? null : MacroProfileSchema.parse(value);
}

function parseComponentsJson(value: Prisma.JsonValue): MealPlanEntryResponse['components'] {
  return value === null ? null : CompoundMealComponentsArraySchema.parse(value);
}

/**
 * Parses stored `components` JSONB into contract components, or `null` when absent
 * or unparseable. Response mapping uses the strict `parseComponentsJson` above;
 * reference extraction tolerates corrupt rows instead of throwing.
 */
export function parseStoredComponents(value: Prisma.JsonValue): readonly CompoundMealComponent[] | null {
  if (value === null) return null;
  const parsed = CompoundMealComponentsArraySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Collects the deduplicated Component `recipeId`/`productId` references across component lists. */
export function collectComponentReferenceIds(components: readonly CompoundMealComponent[]): {
  recipeIds: string[];
  productIds: string[];
} {
  const recipeIds = new Set<string>();
  const productIds = new Set<string>();
  for (const component of components) {
    if (component.recipeId) recipeIds.add(component.recipeId);
    if (component.productId) productIds.add(component.productId);
  }
  return { recipeIds: [...recipeIds], productIds: [...productIds] };
}

/**
 * Resolves the Member-owned component-recipe macro sources referenced across a batch of
 * entries in one query, or `undefined` when no entry references a component recipe.
 * Shared by response mapping and day-macro resolution so both perform the same
 * batched lookup once per call.
 */
export async function loadComponentRecipeMacros(
  prisma: Pick<PrismaService, 'recipe'>,
  userId: string,
  records: readonly MealPlanEntryRecord[]
): Promise<ComponentRecipeMacros | undefined> {
  const components = records.flatMap(record => parseStoredComponents(record.components) ?? []);
  const { recipeIds } = collectComponentReferenceIds(components);
  if (recipeIds.length === 0) return undefined;

  const recipes = await prisma.recipe.findMany({
    where: { id: { in: recipeIds }, ownerUserId: userId },
    select: { id: true, cachedPerPortionMacros: true, unitConversions: true },
  });
  return new Map<string, ComponentRecipeMacroSource>(recipes.map(recipe => [recipe.id, recipe]));
}

/**
 * Derives a referenced recipe's per-100g macros via the engine's shared
 * `macrosPer100gFromPortion`: `cachedPerPortionMacros` scaled by
 * `100 / unitConversions.gramsPerPortion`. Returns `null` when either the cached
 * macros or a positive `gramsPerPortion` is missing, so callers can fall back.
 */
function macrosPer100gFromRecipe(source: ComponentRecipeMacroSource | undefined): MacroProfile | null {
  if (!source) return null;

  const cachedMacros = MacroProfileSchema.safeParse(source.cachedPerPortionMacros);
  if (!cachedMacros.success) return null;

  const conversions = UnitConversionsSchema.safeParse(source.unitConversions ?? {});
  const gramsPerPortion = conversions.success ? conversions.data.gramsPerPortion : undefined;

  return macrosPer100gFromPortion(cachedMacros.data, gramsPerPortion);
}

/**
 * Resolves one component's per-100g macros. Recipe-linked components resolve live
 * from the referenced recipe (matching recipe entries, which always read
 * `cachedPerPortionMacros`), falling back to the component's own `macrosPer100g`
 * snapshot when the recipe is unavailable (deleted recipe, missing cache or
 * conversion metadata). Product-linked and ad-hoc components carry their own
 * `macrosPer100g`. Unresolved components yield `null` and contribute zero.
 */
function resolveComponentMacrosPer100g(
  component: CompoundMealComponent,
  componentRecipes: ComponentRecipeMacros | undefined
): MacroProfile | null {
  if (component.recipeId) {
    const fromRecipe = macrosPer100gFromRecipe(componentRecipes?.get(component.recipeId));
    if (fromRecipe) return fromRecipe;
  }
  return component.macrosPer100g ?? null;
}

/**
 * Compound entry macros: sums every component via `calculateCompoundMealMacros`
 * (independent of `cookPortions`). Unresolved components contribute zero, and the
 * entry yields `null` only when NO component resolves to macros — mirroring recipe
 * entries, which return `null` without `cachedPerPortionMacros`.
 */
function computeCompoundEntryMacros(
  record: MealPlanEntryRecord,
  componentRecipes: ComponentRecipeMacros | undefined
): MacroProfile | null {
  const components = parseStoredComponents(record.components) ?? [];
  const resolved = components.map(component => ({
    eatGrams: component.eatGrams,
    macrosPer100g: resolveComponentMacrosPer100g(component, componentRecipes),
  }));
  if (!resolved.some(component => component.macrosPer100g !== null)) return null;
  return calculateCompoundMealMacros(resolved);
}

const ZERO_MACROS: MacroProfile = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };

/**
 * Personal macros for one entry: recipe per-portion macros scaled by
 * `eatPortions`/`eatUnit`, a Compound Meal's components summed via
 * `calculateCompoundMealMacros` (see `computeCompoundEntryMacros`), or a Quick
 * Kcal entry's manual per-serving `quickMacros` snapshot as-is (matching the
 * engine's `calculateDailyMacros`, which consumes entry macros precomputed).
 * `Eating Out` entries zero out for every entry kind.
 */
export function computeEntryMacros(
  record: MealPlanEntryRecord,
  componentRecipes?: ComponentRecipeMacros
): MacroProfile | null {
  if (record.eatingOut) return { ...ZERO_MACROS };

  const entryKind = deriveEntryKind(record);
  if (entryKind === 'compound') return computeCompoundEntryMacros(record, componentRecipes);
  if (entryKind === 'quick') return parseQuickMacrosJson(record.quickMacros);

  const cachedMacros = record.recipe?.cachedPerPortionMacros ?? null;
  if (cachedMacros === null) return null;

  const macros = MacroProfileSchema.parse(cachedMacros);
  const conversions = UnitConversionsSchema.parse(record.recipe?.unitConversions ?? {});

  try {
    return calculateRecipeMealMacros(macros, record.eatPortions, EAT_UNIT_TO_CONTRACT[record.eatUnit], conversions);
  } catch {
    return null;
  }
}

/** Maps a persisted Prisma `MealPlanEntry` record (with recipe macros) to a Zod-validated response DTO. */
export function mapMealPlanEntryToResponse(
  record: MealPlanEntryRecord,
  componentRecipes?: ComponentRecipeMacros
): MealPlanEntryResponse {
  return {
    id: record.id,
    userId: record.userId,
    householdId: record.householdId,
    planDate: formatPlanDate(record.planDate),
    slot: MEAL_SLOT_TO_CONTRACT[record.slot],
    recipeId: record.recipeId,
    entryKind: deriveEntryKind(record),
    cookPortions: record.cookPortions,
    eatPortions: record.eatPortions,
    eatUnit: EAT_UNIT_TO_CONTRACT[record.eatUnit],
    eatingOut: record.eatingOut,
    customLabel: record.customLabel,
    quickMacros: parseQuickMacrosJson(record.quickMacros),
    components: parseComponentsJson(record.components),
    computedMacros: computeEntryMacros(record, componentRecipes),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

/**
 * Maps persisted records to responses, resolving Compound Meal component recipes once per
 * batch (Member-owned references only). Shared by both meal-plans services so the batched
 * component lookup exists in one place.
 */
export async function mapMealPlanEntryRecords(
  prisma: Pick<PrismaService, 'recipe'>,
  userId: string,
  records: readonly MealPlanEntryRecord[]
): Promise<MealPlanEntryResponse[]> {
  if (records.length === 0) return [];
  const componentRecipes = await loadComponentRecipeMacros(prisma, userId, records);
  return records.map(record => mapMealPlanEntryToResponse(record, componentRecipes));
}
