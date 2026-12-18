import type { MealPlanEntryResponse, UpdateMealPlanEntryInput } from '@kajet/shared-contracts';
import { ZenToastService } from '@ui/toast';

import { MealPlansApiService } from '../services/meal-plans-api.service';
import type { EntryPatchMachine, PendingEntryPatch } from './meal-plan.store.types';

/** Trailing debounce for coalesced per-entry PATCH bursts (rapid +/- stepper taps). */
const PATCH_DEBOUNCE_MS = 300;

function payloadsEqual(a: UpdateMealPlanEntryInput, b: UpdateMealPlanEntryInput): boolean {
  const entriesA = Object.entries(a);
  const entriesB = new Map(Object.entries(b));
  return entriesA.length === entriesB.size && entriesA.every(([key, value]) => entriesB.get(key) === value);
}

export interface EntryPatchMachineDeps {
  mealPlansApi: MealPlansApiService;
  toast: ZenToastService;
  /** Applies a full entry replacement to the store's `entries` state. */
  replaceEntry: (id: string, next: MealPlanEntryResponse) => void;
  /** Translated PATCH-failure toast, resolved lazily at rollback time. */
  updateFailedMessage: () => string;
}

/**
 * Optimistic per-entry PATCH machinery shared by the store's stepper mutations: tracks
 * the last confirmed server state per entry (the rollback target), applies changes to
 * the store immediately, and coalesces rapid tap bursts into ONE debounced trailing
 * PATCH whose payload merges every queued change.
 */
export function createEntryPatchMachine(deps: EntryPatchMachineDeps): EntryPatchMachine {
  const { mealPlansApi, toast, replaceEntry, updateFailedMessage } = deps;

  /** Last confirmed server state per entry id — the rollback target for failed mutations. */
  const serverById = new Map<string, MealPlanEntryResponse>();
  const pending = new Map<string, PendingEntryPatch>();

  const syncServerSnapshot = (list: readonly MealPlanEntryResponse[]): void => {
    serverById.clear();
    for (const entry of list) serverById.set(entry.id, entry);
  };

  const confirmServer = (entry: MealPlanEntryResponse): void => {
    serverById.set(entry.id, entry);
  };

  const dropServer = (id: string): void => {
    serverById.delete(id);
  };

  /** Restores the entry to its last confirmed server snapshot — the rollback for failed mutations. */
  const rollbackToServer = (id: string): void => {
    const snapshot = serverById.get(id);
    if (snapshot) replaceEntry(id, snapshot);
  };

  const cancelPending = (id: string): void => {
    const current = pending.get(id);
    if (current?.timer) clearTimeout(current.timer);
    pending.delete(id);
  };

  const schedulePatch = (id: string): void => {
    const current = pending.get(id);
    if (!current) return;
    if (current.timer) clearTimeout(current.timer);
    current.timer = setTimeout(() => flushPatch(id), PATCH_DEBOUNCE_MS);
  };

  const flushPatch = (id: string): void => {
    const current = pending.get(id);
    if (!current || current.inFlight) return;
    current.timer = null;
    current.inFlight = true;
    const sentPayload = current.payload;

    mealPlansApi.update(id, sentPayload).subscribe({
      next: saved => {
        serverById.set(id, saved);
        const latest = pending.get(id);
        if (!latest) return;
        if (!payloadsEqual(latest.payload, sentPayload)) {
          // Taps landed while the request was in flight — send the newer payload next.
          latest.inFlight = false;
          schedulePatch(id);
          return;
        }
        replaceEntry(id, saved);
        pending.delete(id);
      },
      error: () => {
        pending.delete(id);
        rollbackToServer(id);
        toast.error(updateFailedMessage());
      },
    });
  };

  /** Applies an optimistic entry change and queues (coalescing) the trailing PATCH. */
  const queueOptimisticPatch = (id: string, next: MealPlanEntryResponse, payload: UpdateMealPlanEntryInput): void => {
    replaceEntry(id, next);
    const current = pending.get(id);
    if (current) {
      current.payload = { ...current.payload, ...payload };
      if (!current.inFlight) schedulePatch(id);
      return;
    }
    pending.set(id, { payload, timer: null, inFlight: false });
    schedulePatch(id);
  };

  return { syncServerSnapshot, confirmServer, dropServer, rollbackToServer, cancelPending, queueOptimisticPatch };
}
