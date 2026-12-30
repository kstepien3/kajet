import type { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';

import type {
  CreateMealPlanEntryInput,
  MacroProfile,
  MealPlanEntryResponse,
  UpdateMealPlanEntryInput,
} from '@kajet/shared-contracts';
import type { ZenToastService } from '@ui/toast';

import type { MealPlansApiService } from '../services/meal-plans-api.service';
import type { EntryPatchMachine, MealPlanAddQuickParams, MealPlanMethodSources } from './meal-plan.store.types';

const QUICK_MESSAGES = {
  mealAdded: marker('MEAL_PLAN.MEAL_ADDED'),
};

const QUICK_ERROR_KEYS = {
  addFailed: marker('ERRORS.MEAL_PLAN_ADD_FAILED'),
  updateFailed: marker('ERRORS.MEAL_PLAN_UPDATE_FAILED'),
};

/** The store's `addQuickMeal` action: creates a quick entry, optionally saving it as a Product. */
export function createAddQuickMeal(deps: {
  sources: Pick<MealPlanMethodSources, 'patch' | 'entries'>;
  mealPlansApi: Pick<MealPlansApiService, 'create'>;
  toast: Pick<ZenToastService, 'success' | 'error'>;
  transloco: Pick<TranslocoService, 'translate'>;
  machine: Pick<EntryPatchMachine, 'confirmServer'>;
  refreshShopping: () => void;
}): (params: MealPlanAddQuickParams) => void {
  return params => {
    const input: CreateMealPlanEntryInput = {
      planDate: params.planDate,
      slot: params.slot,
      quickMacros: params.quickMacros,
      ...(params.customLabel ? { customLabel: params.customLabel } : {}),
      cookPortions: 1,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      saveQuickAsProduct: params.saveQuickAsProduct ?? false,
    };
    deps.mealPlansApi.create(input).subscribe({
      next: entry => {
        deps.sources.patch({ entries: [...deps.sources.entries(), entry] });
        deps.machine.confirmServer(entry);
        deps.toast.success(deps.transloco.translate(QUICK_MESSAGES.mealAdded, { title: params.customLabel ?? '' }));
        deps.refreshShopping();
        params.onSuccess?.(entry);
      },
      error: () => {
        deps.toast.error(deps.transloco.translate(QUICK_ERROR_KEYS.addFailed));
      },
    });
  };
}

/**
 * The store's `updateQuickMacros` action: patches a quick entry's macros with an
 * optimistic replace and rolls back to the last confirmed snapshot on failure.
 */
export function createUpdateQuickMacros(deps: {
  sources: Pick<MealPlanMethodSources, 'entries'>;
  mealPlansApi: Pick<MealPlansApiService, 'update'>;
  toast: Pick<ZenToastService, 'success' | 'error'>;
  transloco: Pick<TranslocoService, 'translate'>;
  machine: Pick<EntryPatchMachine, 'cancelPending' | 'confirmServer' | 'rollbackToServer'>;
  replaceEntry: (id: string, next: MealPlanEntryResponse) => void;
  refreshShopping: () => void;
}): (id: string, quickMacros: MacroProfile, onSuccess?: (entry: MealPlanEntryResponse) => void) => void {
  return (id, quickMacros, onSuccess) => {
    const entry = deps.sources.entries().find(item => item.id === id);
    if (entry?.entryKind !== 'quick') return;
    // A pending stepper PATCH must never land after (or overwrite) this edit.
    deps.machine.cancelPending(id);

    // Quick entries never scale by portions, so the optimistic snapshot echoes the macros.
    deps.replaceEntry(id, { ...entry, quickMacros, computedMacros: quickMacros });

    const payload: UpdateMealPlanEntryInput = { quickMacros };
    deps.mealPlansApi.update(id, payload).subscribe({
      next: saved => {
        deps.machine.confirmServer(saved);
        deps.replaceEntry(id, saved);
        deps.refreshShopping();
        onSuccess?.(saved);
      },
      error: () => {
        deps.machine.rollbackToServer(id);
        deps.toast.error(deps.transloco.translate(QUICK_ERROR_KEYS.updateFailed));
      },
    });
  };
}
