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

/**
 * Partial PATCH swapping an entry to another Recipe: omits `cookPortions` so the server keeps
 * it, while Eat Portions, Eat Unit, and Eating Out reset; a Compound Meal -> Recipe conversion
 * also clears `components` and `customLabel` so the ADR-0003 strict shape XOR holds.
 */
function buildSwapPayload(entry: MealPlanEntryResponse, recipeId: string): UpdateMealPlanEntryInput {
  return {
    recipeId,
    eatPortions: 1,
    eatUnit: 'portion',
    eatingOut: false,
    ...(entry.entryKind === 'compound' ? { components: null, customLabel: null } : {}),
  };
}

/**
 * The store actions the SwapAndSuggestDialog picks land as (Slice 5B Swap & Lighter Swap):
 * `swapEntry` swaps an entry to another Recipe, `resetEatToPortion` applies the lighter
 * self-reduction (exactly one portion of the same Recipe). Both PATCH immediately after
 * cancelling any pending stepper PATCH — a queued stepper burst must never land after (or
 * roll over) a dialog pick — and surface PATCH failures as a rollback + toast.
 */
export function createDialogPickActions(deps: {
  sources: Pick<MealPlanMethodSources, 'entries'>;
  mealPlansApi: Pick<MealPlansApiService, 'update'>;
  toast: Pick<ZenToastService, 'success' | 'error'>;
  transloco: Pick<TranslocoService, 'translate'>;
  machine: Pick<EntryPatchMachine, 'cancelPending' | 'confirmServer' | 'rollbackToServer'>;
  replaceEntry: (id: string, next: MealPlanEntryResponse) => void;
}): Pick<MealPlanMethods, 'swapEntry' | 'resetEatToPortion'> {
  const failWithRollback = (id: string): void => {
    deps.machine.rollbackToServer(id);
    deps.toast.error(deps.transloco.translate(DIALOG_PICK_ERROR_KEYS.updateFailed));
  };

  const patchEntry = (
    id: string,
    payload: UpdateMealPlanEntryInput,
    onSaved: (saved: MealPlanEntryResponse) => void
  ): void => {
    deps.mealPlansApi.update(id, payload).subscribe({
      next: saved => {
        deps.machine.confirmServer(saved);
        deps.replaceEntry(id, saved);
        onSaved(saved);
      },
      error: () => failWithRollback(id),
    });
  };

  return {
    /** Swaps an entry to another Recipe and toasts the new title on success. */
    swapEntry: (params: MealPlanSwapEntryParams): void => {
      const entry = deps.sources.entries().find(item => item.id === params.id);
      if (!entry) return;
      deps.machine.cancelPending(params.id);

      patchEntry(params.id, buildSwapPayload(entry, params.recipeId), saved => {
        deps.toast.success(deps.transloco.translate(DIALOG_PICK_MESSAGES.mealSwapped, { title: params.title }));
        params.onSuccess?.(saved);
      });
    },

    /**
     * Resets the entry to exactly one `portion` (the self-reduction pick). No-ops when the
     * entry already sits at one portion, so a redundant pick never fires a pointless PATCH.
     */
    resetEatToPortion: (id: string): void => {
      const entry = deps.sources.entries().find(item => item.id === id);
      if (!entry || (entry.eatUnit === 'portion' && entry.eatPortions === 1)) return;
      deps.machine.cancelPending(id);
      patchEntry(id, { eatPortions: 1, eatUnit: 'portion' }, () => undefined);
    },
  };
}
