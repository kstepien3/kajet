import type { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { MealPlanEntryResponse, UpdateMealPlanEntryInput } from '@kajet/shared-contracts';
import type { ZenToastService } from '@ui/toast';

import type { MealPlansApiService } from '../services/meal-plans-api.service';
import type { EntryPatchMachine, MealPlanMethodSources, MealPlanSwapEntryParams } from './meal-plan.store.types';

const SWAP_MESSAGES = {
  mealSwapped: marker('MEAL_PLAN.MEAL_SWAPPED'),
};

const SWAP_ERROR_KEYS = {
  updateFailed: marker('ERRORS.MEAL_PLAN_UPDATE_FAILED'),
};

/**
 * The store's `swapEntry` action: swaps an entry to another Recipe (Slice 5B Swap &
 * Lighter Swap). The partial PATCH omits `cookPortions` so the server keeps it, while
 * Eat Portions, Eat Unit, and Eating Out reset; a Compound Meal -> Recipe conversion
 * also clears `components` and `customLabel` so the ADR-0003 strict shape XOR holds.
 */
export function createSwapEntry(deps: {
  sources: Pick<MealPlanMethodSources, 'entries'>;
  mealPlansApi: Pick<MealPlansApiService, 'update'>;
  toast: Pick<ZenToastService, 'success' | 'error'>;
  transloco: Pick<TranslocoService, 'translate'>;
  machine: Pick<EntryPatchMachine, 'cancelPending' | 'confirmServer' | 'rollbackToServer'>;
  replaceEntry: (id: string, next: MealPlanEntryResponse) => void;
}): (params: MealPlanSwapEntryParams) => void {
  return params => {
    const entry = deps.sources.entries().find(item => item.id === params.id);
    if (!entry) return;
    // A pending stepper PATCH must never land after (or overwrite) the swap.
    deps.machine.cancelPending(params.id);

    const payload: UpdateMealPlanEntryInput = {
      recipeId: params.recipeId,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      ...(entry.entryKind === 'compound' ? { components: null, customLabel: null } : {}),
    };

    deps.mealPlansApi.update(params.id, payload).subscribe({
      next: saved => {
        deps.machine.confirmServer(saved);
        deps.replaceEntry(params.id, saved);
        deps.toast.success(deps.transloco.translate(SWAP_MESSAGES.mealSwapped, { title: params.title }));
        params.onSuccess?.(saved);
      },
      error: () => {
        deps.machine.rollbackToServer(params.id);
        deps.toast.error(deps.transloco.translate(SWAP_ERROR_KEYS.updateFailed));
      },
    });
  };
}
