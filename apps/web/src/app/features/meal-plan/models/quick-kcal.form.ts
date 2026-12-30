import { z } from 'zod';

import type { MacroProfile, MealSlot } from '@kajet/shared-contracts';
import { MealSlotSchema } from '@kajet/shared-contracts';

/** Flat Signal Forms model for the Quick Kcal manual-entry form (Quick Kcal tab + edit dialog). */
export interface QuickKcalFormModel {
  name: string;
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  slot: MealSlot;
  saveQuickAsProduct: boolean;
}

/** Flat Signal Forms model for editing an existing Quick Kcal entry's macros. */
export interface QuickMacrosFormModel {
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
}

const NON_NEGATIVE = z.number().nonnegative();

const QUICK_MACROS_FIELDS = {
  kcal: NON_NEGATIVE,
  proteinG: NON_NEGATIVE,
  carbsG: NON_NEGATIVE,
  fatG: NON_NEGATIVE,
};

/** Mirrors `CreateMealPlanEntrySchema`'s quick-entry fields for the manual-entry form. */
export function createQuickKcalFormSchema(): z.ZodType<QuickKcalFormModel, object> {
  return z.object({
    name: z.string().trim().min(1).max(180),
    ...QUICK_MACROS_FIELDS,
    slot: MealSlotSchema,
    saveQuickAsProduct: z.boolean(),
  });
}

/** The four macro fields the Quick Kcal card's compact Edit action patches. */
export function createQuickMacrosFormSchema(): z.ZodType<QuickMacrosFormModel, object> {
  return z.object(QUICK_MACROS_FIELDS);
}

/** Maps a validated macros model onto the entry's `quickMacros` profile (no portion scaling). */
export function quickMacrosModelToMacros(model: QuickMacrosFormModel): MacroProfile {
  return {
    kcal: model.kcal ?? 0,
    proteinG: model.proteinG ?? 0,
    carbsG: model.carbsG ?? 0,
    fatG: model.fatG ?? 0,
  };
}

/** Seeds the edit dialog's model from an entry's stored `quickMacros` snapshot. */
export function entryToQuickMacrosModel(entry: { quickMacros: MacroProfile | null }): QuickMacrosFormModel {
  return entry.quickMacros ? { ...entry.quickMacros } : { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
}
