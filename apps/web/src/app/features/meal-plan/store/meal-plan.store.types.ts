import type { MealPlanEntryResponse, UpdateMealPlanEntryInput } from '@kajet/shared-contracts';

export interface MealPlanState {
  /** Monday `YYYY-MM-DD` of the loaded ISO week, or `null` before the first successful load. */
  weekStart: string | null;
  entries: readonly MealPlanEntryResponse[];
  isLoading: boolean;
  /** Translated-error i18n key for the last week-load failure; `null` when healthy. */
  error: string | null;
}

/**
 * Per-entry optimistic PATCH queue slot: the latest coalesced payload plus the trailing
 * debounce timer. `inFlight` guards against overlapping requests for the same entry.
 */
export interface PendingEntryPatch {
  payload: UpdateMealPlanEntryInput;
  timer: ReturnType<typeof setTimeout> | null;
  inFlight: boolean;
}
