import { resolveEatPortionMultiplier } from '@kajet/nutrition-engine';
import {
  CompoundMealComponentSchema,
  type EatUnit as ContractEatUnit,
  EatUnitSchema,
  type MacroProfile,
  MacroProfileSchema,
  type MealPlanEntryKind,
  type MealPlanEntryResponse,
  UnitConversionsSchema,
} from '@kajet/shared-contracts';
import { z } from 'zod';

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

export const CONTRACT_TO_EAT_UNIT: Record<ContractEatUnit, EatUnit> = EatUnit;

export const EAT_UNIT_TO_CONTRACT: Record<EatUnit, ContractEatUnit> = EatUnitSchema.enum;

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

const ZERO_MACROS: MacroProfile = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };

function roundMacro(value: number): number {
  return Math.round(value * 10) / 10;
}

function scaleMacros(macros: MacroProfile, multiplier: number): MacroProfile {
  return {
    kcal: Math.round(macros.kcal * multiplier),
    proteinG: roundMacro(macros.proteinG * multiplier),
    carbsG: roundMacro(macros.carbsG * multiplier),
    fatG: roundMacro(macros.fatG * multiplier),
  };
}

/**
 * Personal macros for one entry: recipe per-portion macros scaled by
 * `eatPortions`/`eatUnit`. `Eating Out` entries zero out (matching
 * `calculateDailyMacros` semantics); everything else yields `null` when macros
 * or the eat-unit conversion metadata are missing, or for compound/quick rows
 * whose macro math lands in Slice 4B/4C.
 */
export function computeEntryMacros(record: MealPlanEntryRecord): MacroProfile | null {
  if (record.eatingOut) return { ...ZERO_MACROS };
  if (deriveEntryKind(record) !== 'recipe') return null;

  const cachedMacros = record.recipe?.cachedPerPortionMacros ?? null;
  if (cachedMacros === null) return null;

  const macros = MacroProfileSchema.parse(cachedMacros);
  const conversions = UnitConversionsSchema.parse(record.recipe?.unitConversions ?? {});

  try {
    const multiplier = resolveEatPortionMultiplier(
      record.eatPortions,
      EAT_UNIT_TO_CONTRACT[record.eatUnit],
      conversions
    );
    return scaleMacros(macros, multiplier);
  } catch {
    return null;
  }
}

/** Maps a persisted Prisma `MealPlanEntry` record (with recipe macros) to a Zod-validated response DTO. */
export function mapMealPlanEntryToResponse(record: MealPlanEntryRecord): MealPlanEntryResponse {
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
    computedMacros: computeEntryMacros(record),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
