import { computed, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { getDirectEatStep, roundTo, roundToHalfStep } from '@kajet/nutrition-engine';
import type {
  CreateMealPlanEntryInput,
  EatUnit,
  MealPlanEntryResponse,
  MealSlot,
  RecipeResponse,
  RepeatDayMode,
  UpdateMealPlanEntryInput,
} from '@kajet/shared-contracts';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { ZenToastService } from '@ui/toast';
import { concatMap, EMPTY, mergeMap, pipe, switchMap, tap } from 'rxjs';

import { signalStoreDevtools } from '@/core/devtools';

import { isoWeekStartString } from '../models/meal-plan-date';
import { MealPlansApiService } from '../services/meal-plans-api.service';
import type { MealPlanState, PendingEntryPatch } from './meal-plan.store.types';

/** Trailing debounce for coalesced per-entry PATCH bursts (rapid +/- stepper taps). */
const PATCH_DEBOUNCE_MS = 300;

/** Canonical Meal Slot chronology (GLOSSARY "Meal Slot"); matches the server's week ordering. */
const MEAL_SLOT_ORDER: Record<MealSlot, number> = {
  breakfast: 0,
  lunch_dinner: 1,
  supper: 2,
  snack_other: 3,
};

const MEAL_PLAN_MESSAGES = {
  mealAdded: marker('MEAL_PLAN.MEAL_ADDED'),
  mealRemoved: marker('MEAL_PLAN.MEAL_REMOVED'),
  repeatDone: marker('MEAL_PLAN.REPEAT_DONE'),
} as const;

const MEAL_PLAN_ERROR_KEYS = {
  loadFailed: marker('ERRORS.MEAL_PLAN_LOAD_FAILED'),
  updateFailed: marker('ERRORS.MEAL_PLAN_UPDATE_FAILED'),
  addFailed: marker('ERRORS.MEAL_PLAN_ADD_FAILED'),
  removeFailed: marker('ERRORS.MEAL_PLAN_REMOVE_FAILED'),
  repeatFailed: marker('ERRORS.MEAL_PLAN_REPEAT_FAILED'),
} as const;

const initialState: MealPlanState = {
  weekStart: null,
  entries: [],
  isLoading: false,
  error: null,
};

function payloadsEqual(a: UpdateMealPlanEntryInput, b: UpdateMealPlanEntryInput): boolean {
  const entriesA = Object.entries(a);
  const entriesB = new Map(Object.entries(b));
  return entriesA.length === entriesB.size && entriesA.every(([key, value]) => entriesB.get(key) === value);
}

function sortBySlotChronology(entries: readonly MealPlanEntryResponse[]): MealPlanEntryResponse[] {
  return [...entries].sort((left, right) => MEAL_SLOT_ORDER[left.slot] - MEAL_SLOT_ORDER[right.slot]);
}

export const MealPlanStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ entries }) => ({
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
  })),
  withMethods(
    (
      store,
      mealPlansApi = inject(MealPlansApiService),
      toast = inject(ZenToastService),
      transloco = inject(TranslocoService)
    ) => {
      /** Last confirmed server state per entry id — the rollback target for failed mutations. */
      const serverById = new Map<string, MealPlanEntryResponse>();
      const pending = new Map<string, PendingEntryPatch>();

      const syncServerSnapshot = (list: readonly MealPlanEntryResponse[]): void => {
        serverById.clear();
        for (const entry of list) serverById.set(entry.id, entry);
      };

      const replaceEntry = (id: string, next: MealPlanEntryResponse): void => {
        patchState(store, { entries: store.entries().map(entry => (entry.id === id ? next : entry)) });
      };

      const cancelPending = (id: string): void => {
        const current = pending.get(id);
        if (current?.timer) clearTimeout(current.timer);
        pending.delete(id);
      };

      const schedulePatch = (id: string): void => {
        const current = pending.get(id);
        if (!current) return;
        if (current.timer) clearTimeout(current.timer);
        current.timer = setTimeout(() => flushPatch(id), PATCH_DEBOUNCE_MS);
      };

      const flushPatch = (id: string): void => {
        const current = pending.get(id);
        if (!current || current.inFlight) return;
        current.timer = null;
        current.inFlight = true;
        const sentPayload = current.payload;

        mealPlansApi.update(id, sentPayload).subscribe({
          next: saved => {
            serverById.set(id, saved);
            const latest = pending.get(id);
            if (!latest) return;
            if (!payloadsEqual(latest.payload, sentPayload)) {
              // Taps landed while the request was in flight — send the newer payload next.
              latest.inFlight = false;
              schedulePatch(id);
              return;
            }
            replaceEntry(id, saved);
            pending.delete(id);
          },
          error: () => {
            pending.delete(id);
            const snapshot = serverById.get(id);
            if (snapshot) replaceEntry(id, snapshot);
            toast.error(transloco.translate(MEAL_PLAN_ERROR_KEYS.updateFailed));
          },
        });
      };

      /** Applies an optimistic entry change and queues (coalescing) the trailing PATCH. */
      const queueOptimisticPatch = (
        id: string,
        next: MealPlanEntryResponse,
        payload: UpdateMealPlanEntryInput
      ): void => {
        replaceEntry(id, next);
        const current = pending.get(id);
        if (current) {
          current.payload = { ...current.payload, ...payload };
          if (!current.inFlight) schedulePatch(id);
          return;
        }
        pending.set(id, { payload, timer: null, inFlight: false });
        schedulePatch(id);
      };

      const loadWeek = rxMethod<string>(
        pipe(
          tap(() => patchState(store, { isLoading: true, error: null })),
          switchMap(weekStart =>
            mealPlansApi.listWeek(weekStart).pipe(
              tapResponse({
                next: list => {
                  patchState(store, { weekStart, entries: list, isLoading: false, error: null });
                  syncServerSnapshot(list);
                },
                error: () => {
                  patchState(store, { isLoading: false, error: MEAL_PLAN_ERROR_KEYS.loadFailed });
                },
              })
            )
          )
        )
      );

      const addRecipeMeal = rxMethod<{
        planDate: string;
        slot: MealSlot;
        recipe: RecipeResponse;
        onSuccess?: (entry: MealPlanEntryResponse) => void;
      }>(
        pipe(
          mergeMap(params => {
            const input: CreateMealPlanEntryInput = {
              planDate: params.planDate,
              slot: params.slot,
              recipeId: params.recipe.id,
              cookPortions: roundToHalfStep(params.recipe.baseServings),
              eatPortions: 1,
              eatUnit: 'portion',
              eatingOut: false,
              // Quick Kcal reuse flag (Slice 4C); always false for recipe-backed adds.
              saveQuickAsProduct: false,
            };
            return mealPlansApi.create(input).pipe(
              tapResponse({
                next: entry => {
                  patchState(store, { entries: [...store.entries(), entry] });
                  serverById.set(entry.id, entry);
                  toast.success(transloco.translate(MEAL_PLAN_MESSAGES.mealAdded, { title: params.recipe.title }));
                  params.onSuccess?.(entry);
                },
                error: () => {
                  toast.error(transloco.translate(MEAL_PLAN_ERROR_KEYS.addFailed));
                },
              })
            );
          })
        )
      );

      const removeEntry = rxMethod<string>(
        pipe(
          mergeMap(id => {
            const entry = store.entries().find(item => item.id === id);
            if (!entry) return EMPTY;
            cancelPending(id);
            patchState(store, { entries: store.entries().filter(item => item.id !== id) });
            return mealPlansApi.remove(id).pipe(
              tapResponse({
                next: () => {
                  serverById.delete(id);
                  toast.success(transloco.translate(MEAL_PLAN_MESSAGES.mealRemoved));
                },
                error: () => {
                  patchState(store, { entries: [...store.entries(), entry] });
                  toast.error(transloco.translate(MEAL_PLAN_ERROR_KEYS.removeFailed));
                },
              })
            );
          })
        )
      );

      const repeatDay = rxMethod<{
        sourceDate: string;
        targetDate: string;
        mode: RepeatDayMode;
        onSuccess?: () => void;
      }>(
        pipe(
          concatMap(params =>
            mealPlansApi
              .repeatDay({ sourceDate: params.sourceDate, targetDate: params.targetDate, mode: params.mode })
              .pipe(
                tapResponse({
                  next: targetEntries => {
                    if (isoWeekStartString(params.targetDate) === store.weekStart()) {
                      const replaced = store.entries().filter(entry => entry.planDate === params.targetDate);
                      for (const entry of replaced) serverById.delete(entry.id);
                      for (const entry of targetEntries) serverById.set(entry.id, entry);
                      patchState(store, {
                        entries: [
                          ...store.entries().filter(entry => entry.planDate !== params.targetDate),
                          ...targetEntries,
                        ],
                      });
                    }
                    toast.success(transloco.translate(MEAL_PLAN_MESSAGES.repeatDone));
                    params.onSuccess?.();
                  },
                  error: () => {
                    toast.error(transloco.translate(MEAL_PLAN_ERROR_KEYS.repeatFailed));
                  },
                })
              )
          )
        )
      );

      return {
        loadWeek(weekStart: string): void {
          loadWeek(weekStart);
        },

        dayEntries(date: string): readonly MealPlanEntryResponse[] {
          return store.entriesByDate()[date] ?? [];
        },

        addRecipeMeal(params: {
          planDate: string;
          slot: MealSlot;
          recipe: RecipeResponse;
          onSuccess?: (entry: MealPlanEntryResponse) => void;
        }): void {
          addRecipeMeal(params);
        },

        removeEntry(id: string): void {
          removeEntry(id);
        },

        toggleEatingOut(id: string, eatingOut: boolean): void {
          const entry = store.entries().find(item => item.id === id);
          if (!entry || entry.eatingOut === eatingOut) return;
          queueOptimisticPatch(id, { ...entry, eatingOut }, { eatingOut });
        },

        stepCookPortions(id: string, direction: 1 | -1): void {
          const entry = store.entries().find(item => item.id === id);
          if (!entry) return;
          const next = roundToHalfStep(entry.cookPortions + direction * 0.5);
          if (next === entry.cookPortions) return;
          queueOptimisticPatch(id, { ...entry, cookPortions: next }, { cookPortions: next });
        },

        stepEatPortions(id: string, direction: 1 | -1): void {
          const entry = store.entries().find(item => item.id === id);
          if (!entry) return;
          const step = getDirectEatStep(entry.eatUnit);
          const next = Math.max(step, roundTo(entry.eatPortions + direction * step, 2));
          if (next === entry.eatPortions) return;
          queueOptimisticPatch(id, { ...entry, eatPortions: next }, { eatPortions: next });
        },

        /**
         * Switches the Eat Unit and amount atomically. The caller (meal card) converts the amount
         * via `convertEatAmount` against the recipe's unit conversions before calling this.
         */
        setEatUnit(id: string, eatUnit: EatUnit, eatPortions: number): void {
          const entry = store.entries().find(item => item.id === id);
          if (!entry || (entry.eatUnit === eatUnit && entry.eatPortions === eatPortions)) return;
          queueOptimisticPatch(id, { ...entry, eatUnit, eatPortions }, { eatUnit, eatPortions });
        },

        repeatDay(params: {
          sourceDate: string;
          targetDate: string;
          mode: RepeatDayMode;
          onSuccess?: () => void;
        }): void {
          repeatDay(params);
        },
      };
    }
  ),
  withHooks({
    onInit(store) {
      signalStoreDevtools('MealPlanStore', store);
    },
  })
);
