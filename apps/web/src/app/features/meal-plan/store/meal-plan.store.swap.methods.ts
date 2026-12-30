import type { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';

import type { MealPlanEntryResponse, UpdateMealPlanEntryInput } from '@kajet/shared-contracts';
import type { ZenToastService } from '@ui/toast';

import type { MealPlansApiService } from '../services/meal-plans-api.service';
import type {
  EntryPatchMachine,
  MealPlanMethods,
  MealPlanMethodSources,
  MealPlanSwapEntryParams,
} from './meal-plan.store.types';

const DIALOG_PICK_MESSAGES = {
  mealSwapped: marker('MEAL_PLAN.MEAL_SWAPPED'),
};

const DIALOG_PICK_ERROR_KEYS = {
  updateFailed: marker('ERRORS.MEAL_PLAN_UPDATE_FAILED'),
};

// Omits `cookPortions` so the server preserves it; clearing `components`/`customLabel` satisfies ADR-0003 XOR.
function buildSwapPayload(entry: MealPlanEntryResponse, recipeId: string): UpdateMealPlanEntryInput {
  return {
    recipeId,
    eatPortions: 1,
    eatUnit: 'portion',
    eatingOut: false,
    ...(entry.entryKind === 'compound' ? { components: null, customLabel: null } : {}),
  };
}

// Cancels pending stepper PATCHes first so a queued burst cannot overwrite a dialog pick.
export function createDialogPickActions(deps: {
  sources: Pick<MealPlanMethodSources, 'entries'>;
  mealPlansApi: Pick<MealPlansApiService, 'update'>;
  toast: Pick<ZenToastService, 'success' | 'error'>;
  transloco: Pick<TranslocoService, 'translate'>;
  machine: Pick<EntryPatchMachine, 'cancelPending' | 'confirmServer' | 'rollbackToServer'>;
  replaceEntry: (id: string, next: MealPlanEntryResponse) => void;
  refreshShopping: () => void;
}): Pick<MealPlanMethods, 'swapEntry' | 'resetEatToPortion'> {
  const patchEntry = (
    id: string,
    payload: UpdateMealPlanEntryInput,
    onSaved: (saved: MealPlanEntryResponse) => void
  ): void => {
    deps.mealPlansApi.update(id, payload).subscribe({
      next: saved => {
        deps.machine.confirmServer(saved);
        deps.replaceEntry(id, saved);
        deps.refreshShopping();
        onSaved(saved);
      },
      error: () => {
        deps.machine.rollbackToServer(id);
        deps.toast.error(deps.transloco.translate(DIALOG_PICK_ERROR_KEYS.updateFailed));
      },
    });
  };

  return {
    swapEntry: (params: MealPlanSwapEntryParams): void => {
      const entry = deps.sources.entries().find(item => item.id === params.id);
      if (!entry) return;
      deps.machine.cancelPending(params.id);

      patchEntry(params.id, buildSwapPayload(entry, params.recipeId), saved => {
        deps.toast.success(deps.transloco.translate(DIALOG_PICK_MESSAGES.mealSwapped, { title: params.title }));
        params.onSuccess?.(saved);
      });
    },

    resetEatToPortion: (id: string): void => {
      const entry = deps.sources.entries().find(item => item.id === id);
      if (!entry || (entry.eatUnit === 'portion' && entry.eatPortions === 1)) return;
      deps.machine.cancelPending(id);
      patchEntry(id, { eatPortions: 1, eatUnit: 'portion' }, () => undefined);
    },
  };
}
