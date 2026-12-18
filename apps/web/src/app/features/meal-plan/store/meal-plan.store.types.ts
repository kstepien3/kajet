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

/** Primitives `createEntryPatchMachine` exposes to the store's mutations. */
export interface EntryPatchMachine {
  syncServerSnapshot: (list: readonly MealPlanEntryResponse[]) => void;
  /** Records `entry` as the latest confirmed server state (the rollback target) for its id. */
  confirmServer: (entry: MealPlanEntryResponse) => void;
  /** Drops the confirmed server snapshot for an id (e.g. once its entry is removed). */
  dropServer: (id: string) => void;
  /** Restores the entry to its last confirmed server snapshot, when one exists. */
  rollbackToServer: (id: string) => void;
  cancelPending: (id: string) => void;
  queueOptimisticPatch: (id: string, next: MealPlanEntryResponse, payload: UpdateMealPlanEntryInput) => void;
}
