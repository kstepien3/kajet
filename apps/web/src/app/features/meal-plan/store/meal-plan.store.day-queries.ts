import type { MacroTotals } from '@kajet/nutrition-engine';
import { calculateDailyMacros } from '@kajet/nutrition-engine';
import type { RecipeResponse } from '@kajet/shared-contracts';

import { resolveComponentMacrosPer100g } from '../models/compound-meal.macros';
import type { MealPlanMethods, MealPlanMethodSources } from './meal-plan.store.types';

/** Read-only day queries: the day's entries and its macro totals. */
export function createDayQueries(
  sources: Pick<MealPlanMethodSources, 'entriesByDate'>
): Pick<MealPlanMethods, 'dayEntries' | 'dayMacros'> {
  return {
    dayEntries: date => sources.entriesByDate()[date] ?? [],

    /**
     * Day totals. Compound entries resolve live component macros through the shared
     * policy (`resolveComponentMacrosPer100g`); other kinds use `computedMacros`.
     */
    dayMacros: (date: string, recipesById: Readonly<Record<string, RecipeResponse>>): MacroTotals => {
      const day = sources.entriesByDate()[date] ?? [];
      return calculateDailyMacros(
        day.map(entry =>
          entry.entryKind === 'compound'
            ? {
                components: (entry.components ?? []).map(component => ({
                  eatGrams: component.eatGrams,
                  macrosPer100g: resolveComponentMacrosPer100g(component, recipesById),
                })),
                eatingOut: entry.eatingOut,
              }
            : { macros: entry.computedMacros, eatingOut: entry.eatingOut }
        )
      );
    },
  };
}
