import type { MealPlanEntryResponse, UpdateMealPlanEntryInput } from '@kajet/shared-contracts';
import { ZenToastService } from '@ui/toast';

import { MealPlansApiService } from '../services/meal-plans-api.service';
import type { EntryPatchMachine, PendingEntryPatch } from './meal-plan.store.types';

/** Trailing debounce for coalesced per-entry PATCH bursts (rapid +/- stepper taps). */
const PATCH_DEBOUNCE_MS = 300;

export interface EntryPatchMachineDeps {
  mealPlansApi: MealPlansApiService;
  toast: ZenToastService;
  /** Applies a full entry replacement to the store's `entries` state. */
  replaceEntry: (id: string, next: MealPlanEntryResponse) => void;
  /** Translated PATCH-failure toast, resolved lazily at rollback time. */
  updateFailedMessage: () => string;
  /** Runs after a coalesced PATCH settles cleanly on the server. */
  refreshShopping: () => void;
}

function payloadsEqual(a: UpdateMealPlanEntryInput, b: UpdateMealPlanEntryInput): boolean {
  const entriesA = Object.entries(a);
  const entriesB = new Map(Object.entries(b));
  return entriesA.length === entriesB.size && entriesA.every(([key, value]) => entriesB.get(key) === value);
}

/** Clears a queued patch's trailing debounce timer, if one is armed. */
function clearPatchTimer(slot: PendingEntryPatch | undefined): void {
  if (slot?.timer) clearTimeout(slot.timer);
}

/**
 * Sends one queued payload as a PATCH and reconciles the result: on success the
 * server snapshot becomes the new rollback target (and a newer payload queued
 * mid-flight is sent next); on failure the entry rolls back with a toast.
 */
function sendQueuedPatch(
  runner: {
    serverById: Map<string, MealPlanEntryResponse>;
    pending: Map<string, PendingEntryPatch>;
    mealPlansApi: MealPlansApiService;
    toast: ZenToastService;
    replaceEntry: (id: string, next: MealPlanEntryResponse) => void;
    updateFailedMessage: () => string;
    refreshShopping: () => void;
    schedulePatch: (id: string) => void;
    rollbackToServer: (id: string) => void;
  },
  id: string
): void {
  const current = runner.pending.get(id);
  if (!current || current.inFlight) return;
  current.timer = null;
  current.inFlight = true;
  const sentPayload = current.payload;

  runner.mealPlansApi.update(id, sentPayload).subscribe({
    next: saved => {
      runner.serverById.set(id, saved);
      const latest = runner.pending.get(id);
      if (!latest) return;
      if (!payloadsEqual(latest.payload, sentPayload)) {
        // Taps landed while the request was in flight — send the newer payload next.
        latest.inFlight = false;
        runner.schedulePatch(id);
        return;
      }
      runner.replaceEntry(id, saved);
      runner.pending.delete(id);
      runner.refreshShopping();
    },
    error: () => {
      runner.pending.delete(id);
      runner.rollbackToServer(id);
      runner.toast.error(runner.updateFailedMessage());
    },
  });
}

/**
 * Optimistic per-entry PATCH machinery shared by the store's stepper mutations: tracks
 * the last confirmed server state per entry (the rollback target), applies changes to
 * the store immediately, and coalesces rapid tap bursts into ONE debounced trailing
 * PATCH whose payload merges every queued change.
 */
export function createEntryPatchMachine(deps: EntryPatchMachineDeps): EntryPatchMachine {
  const { replaceEntry } = deps;

  /** Last confirmed server state per entry id — the rollback target for failed mutations. */
  const serverById = new Map<string, MealPlanEntryResponse>();
  const pending = new Map<string, PendingEntryPatch>();

  const rollbackToServer = (id: string): void => {
    const snapshot = serverById.get(id);
    if (snapshot) replaceEntry(id, snapshot);
  };

  const schedulePatch = (id: string): void => {
    const current = pending.get(id);
    if (!current) return;
    clearPatchTimer(current);
    current.timer = setTimeout(() => sendQueuedPatch(runner, id), PATCH_DEBOUNCE_MS);
  };

  const runner = { serverById, pending, ...deps, schedulePatch, rollbackToServer };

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
  const cancelPending = (id: string): void => {
    clearPatchTimer(pending.get(id));
    pending.delete(id);
  };

  /** Applies an optimistic entry change and queues (coalescing) the trailing PATCH. */
  const queueOptimisticPatch = (id: string, next: MealPlanEntryResponse, payload: UpdateMealPlanEntryInput): void => {
    replaceEntry(id, next);
    const current = pending.get(id);
    if (!current) pending.set(id, { payload, timer: null, inFlight: false });
    else {
      current.payload = { ...current.payload, ...payload };
      if (current.inFlight) return;
    }
    schedulePatch(id);
  };

  return { syncServerSnapshot, confirmServer, dropServer, rollbackToServer, cancelPending, queueOptimisticPatch };
}
