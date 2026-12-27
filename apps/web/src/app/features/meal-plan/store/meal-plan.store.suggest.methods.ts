import type { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { tapResponse } from '@ngrx/operators';
import { type RxMethod, rxMethod } from '@ngrx/signals/rxjs-interop';
import type { ZenToastService } from '@ui/toast';
import { concatMap, pipe } from 'rxjs';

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

/** The store's `applySuggestedDay` action: posts the picks and swaps in the server's day slice. */
export function createApplySuggestedDay(deps: {
  sources: Pick<MealPlanMethodSources, 'patch' | 'entries' | 'weekStart'>;
  mealPlansApi: Pick<MealPlansApiService, 'applySuggestedDay'>;
  toast: Pick<ZenToastService, 'success' | 'error'>;
  transloco: Pick<TranslocoService, 'translate'>;
  machine: Pick<EntryPatchMachine, 'dropServer' | 'confirmServer'>;
}): RxMethod<MealPlanApplySuggestedDayParams> {
  return rxMethod<MealPlanApplySuggestedDayParams>(
    pipe(
      concatMap(params =>
        deps.mealPlansApi
          .applySuggestedDay({
            planDate: params.planDate,
            mode: params.mode,
            picks: params.picks.map(pick => ({ slot: pick.slot, recipeId: pick.recipeId })),
          })
          .pipe(
            tapResponse({
              next: appliedEntries => {
                // The server owns the whole day after apply, so only reconcile when
                // the applied date belongs to the loaded week.
                if (isoWeekStartString(params.planDate) === deps.sources.weekStart()) {
                  const replaced = deps.sources.entries().filter(entry => entry.planDate === params.planDate);
                  for (const entry of replaced) deps.machine.dropServer(entry.id);
                  for (const entry of appliedEntries) deps.machine.confirmServer(entry);
                  deps.sources.patch({
                    entries: [
                      ...deps.sources.entries().filter(entry => entry.planDate !== params.planDate),
                      ...appliedEntries,
                    ],
                  });
                }
                deps.toast.success(deps.transloco.translate(SUGGEST_DAY_MESSAGES.applied));
                params.onSuccess?.(appliedEntries);
              },
              error: () => {
                deps.toast.error(deps.transloco.translate(SUGGEST_DAY_ERROR_KEYS.applyFailed));
              },
            })
          )
      )
    )
  );
}
