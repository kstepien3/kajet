import type { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { tapResponse } from '@ngrx/operators';
import { type RxMethod, rxMethod } from '@ngrx/signals/rxjs-interop';
import { concatMap, EMPTY, mergeMap, pipe, switchMap, tap } from 'rxjs';

import type { ShoppingListStore } from '@/features/shopping-list';
import { getDirectEatStep, roundTo, roundToHalfStep } from '@kajet/nutrition-engine';
import type {
  CreateMealPlanEntryInput,
  MealPlanEntryResponse,
  UpdateMealPlanEntryInput,
} from '@kajet/shared-contracts';
import type { ZenToastService } from '@ui/toast';

import type { MealPlansApiService } from '../services/meal-plans-api.service';
import { createDayQueries } from './meal-plan.store.day-queries';
import { createEntryPatchMachine } from './meal-plan.store.optimistic';
import { createAddQuickMeal, createUpdateQuickMacros } from './meal-plan.store.quick.methods';
import { createApplySuggestedDay, reconcileDayEntries } from './meal-plan.store.suggest.methods';
import { createDialogPickActions } from './meal-plan.store.swap.methods';
import type {
  EntryPatchMachine,
  MealPlanAddCompoundParams,
  MealPlanAddRecipeParams,
  MealPlanMethods,
  MealPlanMethodSources,
  MealPlanRepeatDayParams,
  MealPlanUpdateCompoundParams,
} from './meal-plan.store.types';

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

/** The store's `loadWeek` action: fetches the ISO week and seeds the patch machine's snapshots. */
export function createLoadWeek(deps: {
  sources: Pick<MealPlanMethodSources, 'patch' | 'weekStart'>;
  mealPlansApi: Pick<MealPlansApiService, 'listWeek'>;
  machine: Pick<EntryPatchMachine, 'syncServerSnapshot'>;
}): RxMethod<string> {
  return rxMethod<string>(
    pipe(
      tap(() => deps.sources.patch({ isLoading: true, error: null })),
      switchMap(weekStart =>
        deps.mealPlansApi.listWeek(weekStart).pipe(
          tapResponse({
            next: list => {
              deps.sources.patch({ weekStart, entries: list, isLoading: false, error: null });
              deps.machine.syncServerSnapshot(list);
            },
            error: () => {
              deps.sources.patch({ isLoading: false, error: MEAL_PLAN_ERROR_KEYS.loadFailed });
            },
          })
        )
      )
    )
  );
}

/** The store's `addRecipeMeal` action: creates the entry, confirms it, and toasts the title. */
export function createAddRecipeMeal(deps: {
  sources: Pick<MealPlanMethodSources, 'patch' | 'entries'>;
  mealPlansApi: Pick<MealPlansApiService, 'create'>;
  toast: Pick<ZenToastService, 'success' | 'error'>;
  transloco: Pick<TranslocoService, 'translate'>;
  machine: Pick<EntryPatchMachine, 'confirmServer'>;
  refreshShopping: () => void;
}): RxMethod<MealPlanAddRecipeParams> {
  return rxMethod<MealPlanAddRecipeParams>(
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
          saveQuickAsProduct: false,
        };
        return deps.mealPlansApi.create(input).pipe(
          tapResponse({
            next: entry => {
              deps.sources.patch({ entries: [...deps.sources.entries(), entry] });
              deps.machine.confirmServer(entry);
              deps.toast.success(
                deps.transloco.translate(MEAL_PLAN_MESSAGES.mealAdded, { title: params.recipe.title })
              );
              deps.refreshShopping();
              params.onSuccess?.(entry);
            },
            error: () => {
              deps.toast.error(deps.transloco.translate(MEAL_PLAN_ERROR_KEYS.addFailed));
            },
          })
        );
      })
    )
  );
}

/** The store's `removeEntry` action: drops the entry optimistically and re-adds it on failure. */
export function createRemoveEntry(deps: {
  sources: Pick<MealPlanMethodSources, 'patch' | 'entries'>;
  mealPlansApi: Pick<MealPlansApiService, 'remove'>;
  toast: Pick<ZenToastService, 'success' | 'error'>;
  transloco: Pick<TranslocoService, 'translate'>;
  machine: Pick<EntryPatchMachine, 'cancelPending' | 'dropServer'>;
  refreshShopping: () => void;
}): RxMethod<string> {
  return rxMethod<string>(
    pipe(
      mergeMap(id => {
        const entry = deps.sources.entries().find(item => item.id === id);
        if (!entry) return EMPTY;
        deps.machine.cancelPending(id);
        deps.sources.patch({ entries: deps.sources.entries().filter(item => item.id !== id) });
        return deps.mealPlansApi.remove(id).pipe(
          tapResponse({
            next: () => {
              deps.machine.dropServer(id);
              deps.toast.success(deps.transloco.translate(MEAL_PLAN_MESSAGES.mealRemoved));
              deps.refreshShopping();
            },
            error: () => {
              deps.sources.patch({ entries: [...deps.sources.entries(), entry] });
              deps.toast.error(deps.transloco.translate(MEAL_PLAN_ERROR_KEYS.removeFailed));
            },
          })
        );
      })
    )
  );
}

/** The store's `repeatDay` action: copies a day's entries and reconciles the patched machine. */
export function createRepeatDay(deps: {
  sources: Pick<MealPlanMethodSources, 'patch' | 'entries' | 'weekStart'>;
  mealPlansApi: Pick<MealPlansApiService, 'repeatDay'>;
  toast: Pick<ZenToastService, 'success' | 'error'>;
  transloco: Pick<TranslocoService, 'translate'>;
  machine: Pick<EntryPatchMachine, 'dropServer' | 'confirmServer'>;
  refreshShopping: () => void;
}): RxMethod<MealPlanRepeatDayParams> {
  return rxMethod<MealPlanRepeatDayParams>(
    pipe(
      concatMap(params =>
        deps.mealPlansApi
          .repeatDay({ sourceDate: params.sourceDate, targetDate: params.targetDate, mode: params.mode })
          .pipe(
            tapResponse({
              next: targetEntries => {
                reconcileDayEntries(deps, params.targetDate, targetEntries);
                deps.toast.success(deps.transloco.translate(MEAL_PLAN_MESSAGES.repeatDone));
                deps.refreshShopping();
                params.onSuccess?.();
              },
              error: () => {
                deps.toast.error(deps.transloco.translate(MEAL_PLAN_ERROR_KEYS.repeatFailed));
              },
            })
          )
      )
    )
  );
}

/** The store's `addCompoundMeal` action: creates the entry from its component list. */
export function createAddCompoundMeal(deps: {
  sources: Pick<MealPlanMethodSources, 'patch' | 'entries'>;
  mealPlansApi: Pick<MealPlansApiService, 'create'>;
  toast: Pick<ZenToastService, 'success' | 'error'>;
  transloco: Pick<TranslocoService, 'translate'>;
  machine: Pick<EntryPatchMachine, 'confirmServer'>;
  refreshShopping: () => void;
}): (params: MealPlanAddCompoundParams) => void {
  return params => {
    const input: CreateMealPlanEntryInput = {
      planDate: params.planDate,
      slot: params.slot,
      components: [...params.components],
      ...(params.customLabel ? { customLabel: params.customLabel } : {}),
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: false,
    };
    deps.mealPlansApi.create(input).subscribe({
      next: entry => {
        deps.sources.patch({ entries: [...deps.sources.entries(), entry] });
        deps.machine.confirmServer(entry);
        deps.toast.success(deps.transloco.translate(MEAL_PLAN_MESSAGES.mealAdded, { title: entry.customLabel ?? '' }));
        deps.refreshShopping();
        params.onSuccess?.(entry);
      },
      error: () => {
        deps.toast.error(deps.transloco.translate(MEAL_PLAN_ERROR_KEYS.addFailed));
      },
    });
  };
}

/** The store's `updateCompoundMeal` action: saves an edited Compound Meal, rolling back on failure. */
export function createUpdateCompoundMeal(deps: {
  sources: Pick<MealPlanMethodSources, 'entries'>;
  mealPlansApi: Pick<MealPlansApiService, 'update'>;
  toast: Pick<ZenToastService, 'success' | 'error'>;
  transloco: Pick<TranslocoService, 'translate'>;
  machine: Pick<EntryPatchMachine, 'cancelPending' | 'confirmServer' | 'rollbackToServer'>;
  replaceEntry: (id: string, next: MealPlanEntryResponse) => void;
  refreshShopping: () => void;
}): (params: MealPlanUpdateCompoundParams) => void {
  return params => {
    const entry = deps.sources.entries().find(item => item.id === params.id);
    if (entry?.entryKind !== 'compound') return;
    // A pending stepper PATCH must never land after (or overwrite) this save.
    deps.machine.cancelPending(params.id);

    const components = [...params.components];
    const labelPatch = params.customLabel ? { customLabel: params.customLabel } : {};
    deps.replaceEntry(params.id, { ...entry, components, ...labelPatch });

    const payload: UpdateMealPlanEntryInput = { components, ...labelPatch };
    deps.mealPlansApi.update(params.id, payload).subscribe({
      next: saved => {
        deps.machine.confirmServer(saved);
        deps.replaceEntry(params.id, saved);
        deps.toast.success(deps.transloco.translate(MEAL_PLAN_MESSAGES.compoundUpdated));
        deps.refreshShopping();
        params.onSuccess?.(saved);
      },
      error: () => {
        deps.machine.rollbackToServer(params.id);
        deps.toast.error(deps.transloco.translate(MEAL_PLAN_ERROR_KEYS.updateFailed));
      },
    });
  };
}

/**
 * Steps one Compound Meal component's `eatGrams` by its `stepGrams` (25 default,
 * 50 allowed). Decrements clamp at `Math.max(stepGrams, eatGrams - stepGrams)` so
 * `eatGrams > 0` always holds; removal lives in Edit meal only. Personal macros
 * follow the grams — `cookPortions` is never touched.
 */
export function createGramStepper(deps: {
  sources: Pick<MealPlanMethodSources, 'entries'>;
  machine: Pick<EntryPatchMachine, 'queueOptimisticPatch'>;
}): (id: string, componentId: string, direction: 1 | -1) => void {
  return (id, componentId, direction) => {
    const entry = deps.sources.entries().find(item => item.id === id);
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
    deps.machine.queueOptimisticPatch(id, { ...entry, components }, { components });
  };
}

/** Optimistic per-entry stepper mutations: eating-out, cook/eat portions, and the Eat Unit. */
export function createPortionActions(deps: {
  sources: Pick<MealPlanMethodSources, 'entries'>;
  machine: Pick<EntryPatchMachine, 'queueOptimisticPatch'>;
}): Pick<MealPlanMethods, 'toggleEatingOut' | 'stepCookPortions' | 'stepEatPortions' | 'setEatUnit'> {
  return {
    toggleEatingOut: (id, eatingOut): void => {
      const entry = deps.sources.entries().find(item => item.id === id);
      if (!entry || entry.eatingOut === eatingOut) return;
      deps.machine.queueOptimisticPatch(id, { ...entry, eatingOut }, { eatingOut });
    },

    stepCookPortions: (id, direction): void => {
      const entry = deps.sources.entries().find(item => item.id === id);
      if (!entry) return;
      const next = roundToHalfStep(entry.cookPortions + direction * 0.5);
      if (next === entry.cookPortions) return;
      deps.machine.queueOptimisticPatch(id, { ...entry, cookPortions: next }, { cookPortions: next });
    },

    stepEatPortions: (id, direction): void => {
      const entry = deps.sources.entries().find(item => item.id === id);
      if (!entry) return;
      const step = getDirectEatStep(entry.eatUnit);
      const next = Math.max(step, roundTo(entry.eatPortions + direction * step, 2));
      if (next === entry.eatPortions) return;
      deps.machine.queueOptimisticPatch(id, { ...entry, eatPortions: next }, { eatPortions: next });
    },

    /**
     * Switches the Eat Unit and amount atomically. The caller (meal card) converts the amount
     * via `convertEatAmount` against the recipe's unit conversions before calling this.
     */
    setEatUnit: (id, eatUnit, eatPortions): void => {
      const entry = deps.sources.entries().find(item => item.id === id);
      if (!entry || (entry.eatUnit === eatUnit && entry.eatPortions === eatPortions)) return;
      deps.machine.queueOptimisticPatch(id, { ...entry, eatUnit, eatPortions }, { eatUnit, eatPortions });
    },
  };
}

/** Assembles every `withMethods` action of `MealPlanStore` from narrow, typed dependencies. */
export function createMealPlanMethods(deps: {
  sources: MealPlanMethodSources;
  mealPlansApi: MealPlansApiService;
  shoppingList: Pick<InstanceType<typeof ShoppingListStore>, 'refreshSilently'>;
  toast: ZenToastService;
  transloco: TranslocoService;
}): MealPlanMethods {
  const { sources, mealPlansApi, shoppingList, toast, transloco } = deps;

  /** Fires a silent Shopping List refresh after a successful meal-plan mutation. */
  const refreshShopping = (): void => {
    shoppingList.refreshSilently();
  };

  const replaceEntry = (id: string, next: MealPlanEntryResponse): void => {
    sources.patch({ entries: sources.entries().map(entry => (entry.id === id ? next : entry)) });
  };

  /** Last confirmed server state per entry id lives in the patch machine (rollback target). */
  const machine = createEntryPatchMachine({
    mealPlansApi,
    toast,
    replaceEntry,
    updateFailedMessage: () => transloco.translate(MEAL_PLAN_ERROR_KEYS.updateFailed),
    refreshShopping,
  });

  const mutationDeps = { sources, mealPlansApi, toast, transloco, machine, refreshShopping };
  const loadWeek = createLoadWeek({ sources, mealPlansApi, machine });
  const addRecipeMeal = createAddRecipeMeal(mutationDeps);
  const removeEntry = createRemoveEntry(mutationDeps);
  const repeatDay = createRepeatDay(mutationDeps);
  const applySuggestedDay = createApplySuggestedDay(mutationDeps);
  const portionActions = createPortionActions({ sources, machine });

  return {
    loadWeek: weekStart => loadWeek(weekStart),
    ...createDayQueries(sources),
    ...portionActions,
    addRecipeMeal: params => addRecipeMeal(params),
    addCompoundMeal: createAddCompoundMeal(mutationDeps),
    addQuickMeal: createAddQuickMeal(mutationDeps),
    updateCompoundMeal: createUpdateCompoundMeal({ ...mutationDeps, replaceEntry }),
    ...createDialogPickActions({ ...mutationDeps, replaceEntry }),
    updateQuickMacros: createUpdateQuickMacros({ ...mutationDeps, replaceEntry }),
    applySuggestedDay: params => applySuggestedDay(params),
    stepComponentGrams: createGramStepper({ sources, machine }),
    removeEntry: id => removeEntry(id),
    repeatDay: params => repeatDay(params),
    setSelectedDate: date => sources.patch({ selectedDate: date }),
  };
}
