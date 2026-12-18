import { computed, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { MacroTotals } from '@kajet/nutrition-engine';
import { calculateDailyMacros, getDirectEatStep, roundTo, roundToHalfStep } from '@kajet/nutrition-engine';
import type {
  CompoundMealComponent,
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

import { resolveComponentMacrosPer100g } from '../models/compound-meal.form';
import { isoWeekStartString } from '../models/meal-plan-date';
import { MealPlansApiService } from '../services/meal-plans-api.service';
import { createEntryPatchMachine } from './meal-plan.store.optimistic';
import type { MealPlanState } from './meal-plan.store.types';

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
  compoundUpdated: marker('MEAL_PLAN.COMPOUND_UPDATED'),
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
      /** Last confirmed server state per entry id lives in the patch machine (rollback target). */
      const replaceEntry = (id: string, next: MealPlanEntryResponse): void => {
        patchState(store, { entries: store.entries().map(entry => (entry.id === id ? next : entry)) });
      };

      const { serverById, syncServerSnapshot, confirmServer, cancelPending, queueOptimisticPatch } =
        createEntryPatchMachine({
          mealPlansApi,
          toast,
          replaceEntry,
          updateFailedMessage: () => transloco.translate(MEAL_PLAN_ERROR_KEYS.updateFailed),
        });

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
                  confirmServer(entry);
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
                      for (const entry of targetEntries) confirmServer(entry);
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

        /**
         * Day totals. Compound entries sum their live (optimistically steppable)
         * components, resolving each component's per-100g macros through the shared
         * policy (`resolveComponentMacrosPer100g`): live recipe macros from
         * `recipesById` — the same catalogue the card renders from — first, the stored
         * snapshot as fallback, zero when neither resolves. Every other kind uses the
         * server-computed `computedMacros` snapshot.
         */
        dayMacros(date: string, recipesById: Readonly<Record<string, RecipeResponse>> = {}): MacroTotals {
          const day = store.entriesByDate()[date] ?? [];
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

        addRecipeMeal(params: {
          planDate: string;
          slot: MealSlot;
          recipe: RecipeResponse;
          onSuccess?: (entry: MealPlanEntryResponse) => void;
        }): void {
          addRecipeMeal(params);
        },

        addCompoundMeal(params: {
          planDate: string;
          slot: MealSlot;
          components: readonly CompoundMealComponent[];
          /** Meal title; the builder derives a default from component labels when blank. */
          customLabel?: string;
          onSuccess?: (entry: MealPlanEntryResponse) => void;
        }): void {
          const input: CreateMealPlanEntryInput = {
            planDate: params.planDate,
            slot: params.slot,
            components: [...params.components],
            ...(params.customLabel ? { customLabel: params.customLabel } : {}),
            cookPortions: 1,
            eatPortions: 1,
            eatUnit: 'portion',
            eatingOut: false,
            // Quick Kcal reuse flag (Slice 4C); always false for compound adds.
            saveQuickAsProduct: false,
          };
          mealPlansApi.create(input).subscribe({
            next: entry => {
              patchState(store, { entries: [...store.entries(), entry] });
              confirmServer(entry);
              toast.success(transloco.translate(MEAL_PLAN_MESSAGES.mealAdded, { title: entry.customLabel ?? '' }));
              params.onSuccess?.(entry);
            },
            error: () => {
              toast.error(transloco.translate(MEAL_PLAN_ERROR_KEYS.addFailed));
            },
          });
        },

        /**
         * Saves an edited Compound Meal: replaces the entry's full `components` array
         * (the API's gram-stepper PATCH shape) plus an optional new `customLabel`.
         * Applies optimistically, rolls back to the last server state on failure.
         */
        updateCompoundMeal(params: {
          id: string;
          components: readonly CompoundMealComponent[];
          customLabel?: string;
          onSuccess?: (entry: MealPlanEntryResponse) => void;
        }): void {
          const entry = store.entries().find(item => item.id === params.id);
          if (entry?.entryKind !== 'compound') return;
          // A pending stepper PATCH must never land after (or overwrite) this save.
          cancelPending(params.id);

          const components = [...params.components];
          const labelPatch = params.customLabel ? { customLabel: params.customLabel } : {};
          replaceEntry(params.id, { ...entry, components, ...labelPatch });

          const payload: UpdateMealPlanEntryInput = { components, ...labelPatch };
          mealPlansApi.update(params.id, payload).subscribe({
            next: saved => {
              confirmServer(saved);
              replaceEntry(params.id, saved);
              toast.success(transloco.translate(MEAL_PLAN_MESSAGES.compoundUpdated));
              params.onSuccess?.(saved);
            },
            error: () => {
              const snapshot = serverById.get(params.id);
              if (snapshot) replaceEntry(params.id, snapshot);
              toast.error(transloco.translate(MEAL_PLAN_ERROR_KEYS.updateFailed));
            },
          });
        },

        /**
         * Steps one Compound Meal component's `eatGrams` by its `stepGrams` (25 default,
         * 50 allowed). Decrements clamp at `Math.max(stepGrams, eatGrams - stepGrams)` so
         * `eatGrams > 0` always holds; removal lives in Edit meal only. Personal macros
         * follow the grams — `cookPortions` is never touched.
         */
        stepComponentGrams(id: string, componentId: string, direction: 1 | -1): void {
          const entry = store.entries().find(item => item.id === id);
          if (entry?.entryKind !== 'compound' || !entry.components) return;
          const component = entry.components.find(item => item.id === componentId);
          if (!component) return;

          const step = component.stepGrams;
          const nextGrams = direction === 1 ? component.eatGrams + step : Math.max(step, component.eatGrams - step);
          // Reject no-ops and "decrements" that would actually raise grams (the card
          // disables the button once grams sit at or below the step); grams stay > 0.
          const isNoop = nextGrams === component.eatGrams || (direction === -1 && nextGrams > component.eatGrams);
          if (!Number.isFinite(nextGrams) || nextGrams <= 0 || isNoop) return;

          const components = entry.components.map(item =>
            item.id === componentId ? { ...item, eatGrams: nextGrams } : item
          );
          queueOptimisticPatch(id, { ...entry, components }, { components });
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
