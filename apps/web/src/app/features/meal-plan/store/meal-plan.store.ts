import { computed, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';

import { signalStoreDevtools } from '@/core/devtools';
import { ShoppingListStore } from '@/features/shopping-list';
import type { MealPlanEntryResponse, MealSlot } from '@kajet/shared-contracts';
import { ZenToastService } from '@ui/toast';

import { MealPlansApiService } from '../services/meal-plans-api.service';
import { createMealPlanMethods } from './meal-plan.store.methods';
import type { MealPlanMethodSources, MealPlanState } from './meal-plan.store.types';

/** Canonical Meal Slot chronology (GLOSSARY "Meal Slot"); matches the server's week ordering. */
const MEAL_SLOT_ORDER: Record<MealSlot, number> = {
  breakfast: 0,
  lunch_dinner: 1,
  supper: 2,
  snack_other: 3,
};

const initialState: MealPlanState = {
  weekStart: null,
  entries: [],
  isLoading: false,
  error: null,
  selectedDate: null,
};

function sortBySlotChronology(entries: readonly MealPlanEntryResponse[]): MealPlanEntryResponse[] {
  return [...entries].sort((left, right) => MEAL_SLOT_ORDER[left.slot] - MEAL_SLOT_ORDER[right.slot]);
}

export const MealPlanStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ entries, selectedDate }) => ({
    /** Entries grouped by local `YYYY-MM-DD`, each day sorted by Meal Slot chronology. */
    entriesByDate: computed<Record<string, readonly MealPlanEntryResponse[]>>(() => {
      const grouped: Record<string, MealPlanEntryResponse[]> = {};
      for (const entry of entries()) {
        (grouped[entry.planDate] ??= []).push(entry);
      }
      for (const date of Object.keys(grouped)) {
        grouped[date] = sortBySlotChronology(grouped[date]);
      }
      return grouped;
    }),
    /** The selected day's entries, feeding the docked MacroFooter on the Meal Plan route. */
    selectedDayEntries: computed<readonly MealPlanEntryResponse[]>(() => {
      const date = selectedDate();
      if (!date) return [];
      return sortBySlotChronology(entries().filter(entry => entry.planDate === date));
    }),
  })),
  withMethods(
    (
      store,
      mealPlansApi = inject(MealPlansApiService),
      shoppingList = inject(ShoppingListStore),
      toast = inject(ZenToastService),
      transloco = inject(TranslocoService)
    ) => {
      const sources: MealPlanMethodSources = {
        patch: partial => patchState(store, partial),
        entries: store.entries,
        entriesByDate: store.entriesByDate,
        weekStart: store.weekStart,
      };

      return {
        ...createMealPlanMethods({ sources, mealPlansApi, shoppingList, toast, transloco }),
      };
    }
  ),
  withHooks({
    onInit(store) {
      signalStoreDevtools('MealPlanStore', store);
    },
  })
);
