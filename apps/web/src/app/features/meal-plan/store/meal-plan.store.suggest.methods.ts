import type { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { tapResponse } from '@ngrx/operators';
import { type RxMethod, rxMethod } from '@ngrx/signals/rxjs-interop';
import { concatMap, pipe } from 'rxjs';

import type { MealPlanEntryResponse } from '@kajet/shared-contracts';
import type { ZenToastService } from '@ui/toast';

import { isoWeekStartString } from '../models/meal-plan-date';
import type { MealPlansApiService } from '../services/meal-plans-api.service';
import type {
  EntryPatchMachine,
  MealPlanApplySuggestedDayParams,
  MealPlanMethodSources,
} from './meal-plan.store.types';

const SUGGEST_DAY_MESSAGES = {
  applied: marker('MEAL_PLAN.SUGGEST_DAY_APPLIED'),
};

const SUGGEST_DAY_ERROR_KEYS = {
  applyFailed: marker('ERRORS.MEAL_PLAN_SUGGEST_FAILED'),
};

/** Replaces one day's slice and confirmed server snapshots when that date belongs to the loaded week. */
export function reconcileDayEntries(
  deps: {
    sources: Pick<MealPlanMethodSources, 'patch' | 'entries' | 'weekStart'>;
    machine: Pick<EntryPatchMachine, 'dropServer' | 'confirmServer'>;
  },
  date: string,
  nextEntries: readonly MealPlanEntryResponse[]
): void {
  if (isoWeekStartString(date) !== deps.sources.weekStart()) return;
  const current = deps.sources.entries();
  for (const entry of current) {
    if (entry.planDate === date) deps.machine.dropServer(entry.id);
  }
  for (const entry of nextEntries) deps.machine.confirmServer(entry);
  deps.sources.patch({
    entries: [...current.filter(entry => entry.planDate !== date), ...nextEntries],
  });
}

/** The store's `applySuggestedDay` action: posts the picks and swaps in the server's day slice. */
export function createApplySuggestedDay(deps: {
  sources: Pick<MealPlanMethodSources, 'patch' | 'entries' | 'weekStart'>;
  mealPlansApi: Pick<MealPlansApiService, 'applySuggestedDay'>;
  toast: Pick<ZenToastService, 'success' | 'error'>;
  transloco: Pick<TranslocoService, 'translate'>;
  machine: Pick<EntryPatchMachine, 'dropServer' | 'confirmServer'>;
  refreshShopping: () => void;
}): RxMethod<MealPlanApplySuggestedDayParams> {
  return rxMethod<MealPlanApplySuggestedDayParams>(
    pipe(
      concatMap(params =>
        deps.mealPlansApi
          .applySuggestedDay({
            planDate: params.planDate,
            mode: params.mode,
            picks: params.picks,
          })
          .pipe(
            tapResponse({
              next: appliedEntries => {
                reconcileDayEntries(deps, params.planDate, appliedEntries);
                deps.toast.success(deps.transloco.translate(SUGGEST_DAY_MESSAGES.applied));
                deps.refreshShopping();
                params.onSuccess?.(appliedEntries);
              },
              error: () => {
                deps.toast.error(deps.transloco.translate(SUGGEST_DAY_ERROR_KEYS.applyFailed));
                params.onError?.();
              },
            })
          )
      )
    )
  );
}
