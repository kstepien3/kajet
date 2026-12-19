import type { CompoundMealComponent, MacroProfile } from '@kajet/shared-contracts';

import { MealSlot } from '../../generated/prisma/client';
import type { MealPlanEntryRecord } from './meal-plan.mapper';

export const USER_ID = '550e8400-e29b-41d4-a716-446655440001';
export const OTHER_USER_ID = '550e8400-e29b-41d4-a716-446655440002';
export const ENTRY_ID = '550e8400-e29b-41d4-a716-446655440020';
export const RECIPE_ID = '550e8400-e29b-41d4-a716-446655440010';
export const PRODUCT_ID = '550e8400-e29b-41d4-a716-446655440030';
export const MONDAY = new Date('2027-01-04T00:00:00.000Z');
export const SUNDAY = new Date('2027-01-10T00:00:00.000Z');
export const TUESDAY = new Date('2027-01-05T00:00:00.000Z');
export const MONDAY_NOW = new Date('2027-01-04T09:00:00.000Z');

/** A Quick Kcal entry's manual per-serving macro snapshot, as stored on `quickMacros`. */
export const QUICK_MACROS: MacroProfile = { kcal: 250, proteinG: 10, carbsG: 30, fatG: 8 };

/** The oats recipe's cached per-portion macros as stored on the referenced recipe row. */
export const OATS_RECIPE_ROW = {
  id: RECIPE_ID,
  ownerUserId: USER_ID,
  cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
  unitConversions: { gramsPerPortion: 250 },
};

/**
 * Recipe-linked (live-resolved from OATS_RECIPE_ROW), product-linked, and ad-hoc
 * components. Summed macros: {240, 9.8, 37.8, 5.5} + {100, 6.6, 9.6, 4} +
 * {380, 13, 66, 7} = {720, 29.4, 113.4, 16.5}.
 */
export const COMPOUND_COMPONENTS: CompoundMealComponent[] = [
  { id: 'comp-oats', label: 'Overnight Oats', eatGrams: 250, stepGrams: 25, recipeId: RECIPE_ID },
  {
    id: 'comp-yogurt',
    label: 'Greek Yogurt',
    eatGrams: 200,
    stepGrams: 25,
    productId: PRODUCT_ID,
    macrosPer100g: { kcal: 50, proteinG: 3.3, carbsG: 4.8, fatG: 2 },
  },
  {
    id: 'comp-honey',
    label: 'Honey',
    eatGrams: 100,
    stepGrams: 25,
    macrosPer100g: { kcal: 380, proteinG: 13, carbsG: 66, fatG: 7 },
  },
];

export function makeEntryRecord(overrides?: Partial<MealPlanEntryRecord>): MealPlanEntryRecord {
  return {
    id: ENTRY_ID,
    userId: USER_ID,
    householdId: null,
    planDate: MONDAY,
    slot: MealSlot.breakfast,
    recipeId: RECIPE_ID,
    cookPortions: 1,
    eatPortions: 1,
    eatUnit: 'portion',
    eatingOut: false,
    customLabel: null,
    quickMacros: null,
    components: null,
    createdAt: MONDAY_NOW,
    updatedAt: MONDAY_NOW,
    recipe: {
      cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
      unitConversions: { gramsPerPortion: 250 },
    },
    ...overrides,
  };
}

export function makeCompoundRecord(overrides?: Partial<MealPlanEntryRecord>): MealPlanEntryRecord {
  return makeEntryRecord({
    recipeId: null,
    recipe: null,
    components: COMPOUND_COMPONENTS,
    ...overrides,
  });
}

export function makeQuickRecord(overrides?: Partial<MealPlanEntryRecord>): MealPlanEntryRecord {
  return makeEntryRecord({
    recipeId: null,
    recipe: null,
    customLabel: 'Protein bar',
    quickMacros: QUICK_MACROS,
    ...overrides,
  });
}
