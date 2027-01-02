import { marker } from '@jsverse/transloco-keys-manager/marker';
import { tapResponse } from '@ngrx/operators';
import { forkJoin, type Observable } from 'rxjs';

import type { PantryStaple, ShoppingListItem } from '@kajet/shared-contracts';

import { addDaysToDateString, selectedDatesKey } from './shopping-list.store.selection';
import type {
  PantryStapleFields,
  ShoppingListFetchState,
  ShoppingListMethods,
  ShoppingListMethodsDeps,
} from './shopping-list.store.types';

const ERROR_KEYS = {
  load: marker('ERRORS.SHOPPING_LIST_LOAD_FAILED'),
  save: marker('ERRORS.SHOPPING_LIST_SAVE_FAILED'),
  delete: marker('ERRORS.SHOPPING_LIST_DELETE_FAILED'),
} as const;

const SUCCESS_KEYS = {
  itemAdded: marker('SHOPPING_LIST.ITEM_ADDED'),
  itemUpdated: marker('SHOPPING_LIST.ITEM_UPDATED'),
  stapleAdded: marker('SHOPPING_LIST.PANTRY.STAPLE_ADDED'),
  stapleUpdated: marker('SHOPPING_LIST.PANTRY.STAPLE_UPDATED'),
  stapleDeleted: marker('SHOPPING_LIST.PANTRY.STAPLE_DELETED'),
  stapleAddedToList: marker('SHOPPING_LIST.PANTRY.STAPLE_ADDED_TO_LIST'),
} as const;

/** Runs a `saving`-flagged mutation, toasting on failure without blanking the loaded list. */
function runSave<T>(
  deps: ShoppingListMethodsDeps,
  request$: Observable<T>,
  errorKey: string,
  onSuccess?: (item: T) => void
): void {
  deps.sources.patch({ saving: true });
  request$
    .pipe(
      tapResponse({
        next: saved => {
          deps.sources.patch({ saving: false });
          onSuccess?.(saved);
        },
        error: () => {
          deps.sources.patch({ saving: false });
          deps.toast.error(deps.transloco.translate(errorKey));
        },
      })
    )
    .subscribe();
}

/** Fan-out GET of the rolling Shopping List plus its Pantry Staples, with the silent-refresh guard. */
export function createShoppingListFetch(deps: ShoppingListMethodsDeps): ShoppingListFetchState {
  const { api, sources, toast, transloco } = deps;
  let loaded = false;

  const fetch = (showLoading: boolean): void => {
    if (!showLoading && !loaded) return;
    if (showLoading) sources.patch({ loading: true, error: null });
    forkJoin({
      list: api.list(sources.anchorDate(), sources.selectedDates()),
      staples: api.listStaples(sources.anchorDate()),
    })
      .pipe(
        tapResponse({
          next: ({ list, staples }) => {
            loaded = true;
            sources.patch({
              items: list.items,
              pantryStaples: staples,
              plannedMealsCount: list.plannedMealsCount,
              dayMealCounts: list.dayMealCounts,
              loading: false,
              error: null,
            });
          },
          error: () => {
            if (!showLoading) return;
            sources.patch({ loading: false, error: ERROR_KEYS.load });
            toast.error(transloco.translate(ERROR_KEYS.load));
          },
        })
      )
      .subscribe();
  };

  return { fetch, hasLoaded: () => loaded };
}

export function createShoppingListLoader(
  deps: ShoppingListMethodsDeps,
  fetchAll: (showLoading: boolean) => void,
  hasLoaded: () => boolean
): Pick<ShoppingListMethods, 'hydrate' | 'ensureLoaded' | 'refreshSilently' | 'shiftWindow' | 'toggleDate'> {
  const { sources, storage } = deps;

  return {
    hydrate: () => fetchAll(true),
    ensureLoaded: () => (hasLoaded() ? fetchAll(false) : fetchAll(true)),
    refreshSilently: () => fetchAll(false),
    shiftWindow: (weeks: number): void => {
      const anchor = sources.anchorDate();
      const target = addDaysToDateString(sources.visibleWindowStart(), weeks * 7);
      sources.patch({ visibleWindowStart: target < anchor ? anchor : target });
    },
    toggleDate: (date: string): void => {
      const dates = sources.selectedDates();
      const next = dates.includes(date) ? dates.filter(item => item !== date) : [...dates, date];
      if (!next.length) return;
      storage.setItem(selectedDatesKey(sources.anchorDate()), JSON.stringify(next));
      sources.patch({ selectedDates: next });
      fetchAll(true);
    },
  };
}

export function createShoppingListCheck(
  deps: ShoppingListMethodsDeps,
  refresh: () => void
): Pick<ShoppingListMethods, 'setChecked'> {
  const { api, sources, toast, transloco } = deps;

  return {
    setChecked: (item: ShoppingListItem, checked: boolean): void => {
      const updated = { ...item, checked };
      sources.patch({ items: sources.items().map(entry => (entry.id === item.id ? updated : entry)) });
      // Grouped manual rows fold several adds under one checkbox, so every member is PATCHed;
      // the whole optimistic flip rolls back together if any request fails.
      const memberIds =
        item.isManual && item.sources.length > 1
          ? item.sources.map(source => source.shoppingListItemId).filter((id): id is string => Boolean(id))
          : [];
      forkJoin((memberIds.length ? memberIds : [item.id]).map(id => api.update(id, { checked })))
        .pipe(
          tapResponse({
            next: () => {
              // Checking a pantry-linked row flips the staple's lastBoughtAt/isLow server-side,
              // so the accordion only stays truthful after a silent re-fetch.
              if (item.pantryStapleId !== null) refresh();
            },
            error: () => {
              sources.patch({ items: sources.items().map(entry => (entry.id === item.id ? item : entry)) });
              toast.error(transloco.translate(ERROR_KEYS.save));
            },
          })
        )
        .subscribe();
    },
  };
}

export function createShoppingListManualItems(
  deps: ShoppingListMethodsDeps
): Pick<ShoppingListMethods, 'createManualItem' | 'updateManualItem' | 'deleteManualItem'> {
  const { api } = deps;

  return {
    createManualItem: params =>
      runSave(
        deps,
        api.create({
          anchorDate: params.anchorDate,
          name: params.name,
          quantity: params.quantity,
          unit: params.unit,
          aisle: params.aisle,
        }),
        ERROR_KEYS.save,
        saved => {
          deps.toast.success(deps.transloco.translate(SUCCESS_KEYS.itemAdded));
          params.onSuccess?.(saved);
        }
      ),
    updateManualItem: params =>
      runSave(
        deps,
        api.update(params.id, {
          name: params.name,
          quantity: params.quantity,
          unit: params.unit,
          aisle: params.aisle,
          checked: params.checked,
        }),
        ERROR_KEYS.save,
        saved => {
          deps.toast.success(deps.transloco.translate(SUCCESS_KEYS.itemUpdated));
          params.onSuccess?.(saved);
        }
      ),
    deleteManualItem: params =>
      runSave(deps, api.remove(params.id), ERROR_KEYS.delete, () => {
        // Deleting the item being edited returns the quick bar to add mode.
        if (deps.sources.editingManualItemId() === params.id) deps.sources.patch({ editingManualItemId: null });
        params.onSuccess?.();
      }),
  };
}

export function createShoppingListEditing(
  deps: Pick<ShoppingListMethodsDeps, 'sources'>
): Pick<ShoppingListMethods, 'beginEditingManualItem' | 'cancelEditingManualItem'> {
  return {
    beginEditingManualItem: id => deps.sources.patch({ editingManualItemId: id }),
    cancelEditingManualItem: () => deps.sources.patch({ editingManualItemId: null }),
  };
}

/** The four writable Pantry Staple fields shared by the create and update payloads. */
function stapleFieldsFrom(params: PantryStapleFields): PantryStapleFields {
  return {
    name: params.name,
    aisle: params.aisle,
    defaultQuantity: params.defaultQuantity,
    defaultUnit: params.defaultUnit,
  };
}

/**
 * Pantry Staple CRUD plus one-tap `+ Add to list`. Every mutation silently re-fetches the
 * Shopping List and Pantry Staples together, because creating or renaming a staple changes
 * which aggregated rows the list excludes and re-adding flips `isOnList`/`onListQuantity`/`isLow`.
 */
export function createShoppingListPantryStaples(
  deps: ShoppingListMethodsDeps,
  refresh: () => void
): Pick<ShoppingListMethods, 'createStaple' | 'updateStaple' | 'deleteStaple' | 'addStapleToList'> {
  const { api, toast, transloco } = deps;

  /** Runs a staple mutation, toasts its success message, then re-fetches list and pantry state. */
  const saveStaple = (
    request$: Observable<PantryStaple>,
    successMessage: (saved: PantryStaple) => string,
    onSuccess?: (staple: PantryStaple) => void
  ): void =>
    runSave(deps, request$, ERROR_KEYS.save, saved => {
      toast.success(successMessage(saved));
      refresh();
      onSuccess?.(saved);
    });

  return {
    createStaple: params =>
      saveStaple(
        api.createStaple(stapleFieldsFrom(params)),
        () => transloco.translate(SUCCESS_KEYS.stapleAdded),
        params.onSuccess
      ),
    updateStaple: params =>
      saveStaple(
        api.updateStaple(params.id, stapleFieldsFrom(params)),
        () => transloco.translate(SUCCESS_KEYS.stapleUpdated),
        params.onSuccess
      ),
    deleteStaple: params =>
      runSave(deps, api.deleteStaple(params.id), ERROR_KEYS.delete, () => {
        toast.success(transloco.translate(SUCCESS_KEYS.stapleDeleted));
        refresh();
        params.onSuccess?.();
      }),
    addStapleToList: params =>
      saveStaple(
        api.addStapleToList(params.id, params.anchorDate),
        saved => transloco.translate(SUCCESS_KEYS.stapleAddedToList, { name: saved.name }),
        params.onSuccess
      ),
  };
}

/** Assembles every `withMethods` action of `ShoppingListStore` from narrow, typed dependencies. */
export function createShoppingListMethods(
  deps: ShoppingListMethodsDeps
): Omit<ShoppingListMethods, 'beginEditingManualItem' | 'cancelEditingManualItem'> {
  const fetchState = createShoppingListFetch(deps);
  const loader = createShoppingListLoader(deps, fetchState.fetch, fetchState.hasLoaded);
  return {
    ...loader,
    ...createShoppingListCheck(deps, loader.refreshSilently),
    ...createShoppingListManualItems(deps),
    ...createShoppingListPantryStaples(deps, loader.refreshSilently),
  };
}
