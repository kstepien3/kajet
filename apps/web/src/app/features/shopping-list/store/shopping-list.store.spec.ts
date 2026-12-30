import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { LocalStorageService } from '@/core/storage';
import type { PantryStaple } from '@kajet/shared-contracts';
import { ZenToastService } from '@ui/toast';

import {
  createMockPantryStaple,
  createMockShoppingListItem,
  createMockShoppingListResponse,
  defaultShoppingSelection,
  localDate,
} from '../testing/mock-shopping-list';
import { clearSelectedDatesStorage } from '../testing/selection-storage-cleanup';
import { ShoppingListStore } from './shopping-list.store';
import { selectedDatesKey } from './shopping-list.store.selection';

describe('ShoppingListStore', () => {
  afterEach(clearSelectedDatesStorage);

  function setup(options: { storedEntries?: Record<string, string> } = {}) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const storage = TestBed.inject(LocalStorageService);
    for (const [key, value] of Object.entries(options.storedEntries ?? {})) {
      storage.setItem(key, value);
    }

    const store = TestBed.inject(ShoppingListStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const toast = TestBed.inject(ZenToastService);

    return { store, storage, httpTesting, errorSpy: vi.spyOn(toast, 'error'), successSpy: vi.spyOn(toast, 'success') };
  }

  function flushFetch(
    httpTesting: HttpTestingController,
    response = createMockShoppingListResponse(),
    staples: PantryStaple[] = []
  ): void {
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list').flush(response);
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush(staples);
  }

  function hydrateWith(
    httpTesting: HttpTestingController,
    response = createMockShoppingListResponse(),
    staples: PantryStaple[] = []
  ): InstanceType<typeof ShoppingListStore> {
    const store = TestBed.inject(ShoppingListStore);
    store.hydrate();
    flushFetch(httpTesting, response, staples);
    return store;
  }

  describe('initial selection state', () => {
    it('should default to a 7-day selection starting at local today', () => {
      const { store } = setup();

      expect(store.anchorDate()).toBe(localDate(0));
      expect(store.visibleWindowStart()).toBe(localDate(0));
      expect(store.selectedDates()).toEqual(defaultShoppingSelection());
    });

    it('should restore the stored selection keyed by the current anchorDate', () => {
      const stored = [localDate(0), localDate(2), localDate(9)];
      const { store } = setup({
        storedEntries: { [selectedDatesKey(localDate(0))]: JSON.stringify(stored) },
      });

      expect(store.selectedDates()).toEqual(stored);
    });

    it('should start fresh when the stored selection belongs to an earlier day', () => {
      const { store } = setup({
        storedEntries: { [selectedDatesKey(localDate(-1))]: JSON.stringify([localDate(-1)]) },
      });

      expect(store.selectedDates()).toEqual(defaultShoppingSelection());
    });

    it('should fall back to the default selection when the stored selection is corrupt', () => {
      const { store } = setup({
        storedEntries: { [selectedDatesKey(localDate(0))]: 'not-json' },
      });

      expect(store.selectedDates()).toEqual(defaultShoppingSelection());
    });
  });

  describe('hydrate', () => {
    it('should GET the list with anchorDate and comma-joined dates, seeding items and pantry staples', () => {
      const { store, httpTesting } = setup();
      const items = [createMockShoppingListItem({ name: 'Eggs' })];
      const staples = [createMockPantryStaple()];

      store.hydrate();
      expect(store.loading()).toBe(true);

      const listReq = httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list');
      expect(listReq.request.params.get('anchorDate')).toBe(localDate(0));
      expect(listReq.request.params.get('dates')).toBe(defaultShoppingSelection().join(','));
      listReq.flush(
        createMockShoppingListResponse({ items, plannedMealsCount: 3, dayMealCounts: { [localDate(0)]: 2 } })
      );

      const staplesReq = httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples');
      expect(staplesReq.request.params.get('anchorDate')).toBe(localDate(0));
      staplesReq.flush(staples);

      expect(store.loading()).toBe(false);
      expect(store.error()).toBeNull();
      expect(store.items()).toEqual(items);
      expect(store.pantryStaples()).toEqual(staples);
      expect(store.plannedMealsCount()).toBe(3);
      expect(store.dayMealCounts()).toEqual({ [localDate(0)]: 2 });
      expect(store.toBuyCount()).toBe(1);
      httpTesting.verify();
    });

    it('should expose the load error key and toast when the request fails', () => {
      const { store, httpTesting, errorSpy } = setup();

      store.hydrate();
      httpTesting.expectOne(req => req.url === '/api/pantry-staples').flush([]);
      httpTesting
        .expectOne(req => req.url === '/api/shopping-list')
        .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

      expect(store.loading()).toBe(false);
      expect(store.error()).toBe('ERRORS.SHOPPING_LIST_LOAD_FAILED');
      expect(errorSpy).toHaveBeenCalledTimes(1);
      httpTesting.verify();
    });
  });

  describe('shiftWindow', () => {
    it('should page the visible window forward a week and refetch', () => {
      const { store, httpTesting } = setup();
      hydrateWith(httpTesting);

      store.shiftWindow(1);
      expect(store.visibleWindowStart()).toBe(localDate(7));
      flushFetch(httpTesting);
      httpTesting.verify();
    });

    it('should clamp paging back at the anchor date', () => {
      const { store, httpTesting } = setup();
      hydrateWith(httpTesting);

      store.shiftWindow(-1);
      expect(store.visibleWindowStart()).toBe(localDate(0));
      flushFetch(httpTesting);

      store.shiftWindow(1);
      expect(store.visibleWindowStart()).toBe(localDate(7));
      flushFetch(httpTesting);

      store.shiftWindow(-2);
      expect(store.visibleWindowStart()).toBe(localDate(0));
      flushFetch(httpTesting);
      httpTesting.verify();
    });
  });

  describe('toggleDate', () => {
    it('should toggle a date off and back on while persisting the selection', () => {
      const { store, storage, httpTesting } = setup();

      store.toggleDate(localDate(3));
      expect(store.selectedDates()).toHaveLength(6);
      expect(store.selectedDates()).not.toContain(localDate(3));
      flushFetch(httpTesting);

      store.toggleDate(localDate(3));
      expect(store.selectedDates()).toContain(localDate(3));
      expect(JSON.parse(storage.getItem(selectedDatesKey(localDate(0))) ?? 'null')).toEqual(store.selectedDates());
      flushFetch(httpTesting);
      httpTesting.verify();
    });

    it('should never empty the selection', () => {
      const { store } = setup({
        storedEntries: { [selectedDatesKey(localDate(0))]: JSON.stringify([localDate(0)]) },
      });

      store.toggleDate(localDate(0));

      expect(store.selectedDates()).toEqual([localDate(0)]);
    });

    it('should keep a selection made outside the visible window across paging', () => {
      const { store, httpTesting } = setup();
      hydrateWith(httpTesting);

      store.toggleDate(localDate(30));
      expect(store.selectedDates()).toContain(localDate(30));
      flushFetch(httpTesting);

      store.shiftWindow(1);
      expect(store.visibleWindowStart()).toBe(localDate(7));
      expect(store.selectedDates()).toContain(localDate(30));
      flushFetch(httpTesting);
      httpTesting.verify();
    });
  });

  describe('setChecked', () => {
    it('should flip checked optimistically and PATCH the item', () => {
      const { store, httpTesting } = setup();
      const item = createMockShoppingListItem();
      hydrateWith(httpTesting, createMockShoppingListResponse({ items: [item] }));

      store.setChecked(item, true);
      expect(store.items()[0]?.checked).toBe(true);

      const req = httpTesting.expectOne(`/api/shopping-list/items/${item.id}`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ checked: true });
      req.flush(createMockShoppingListItem({ checked: true }));

      expect(store.items()[0]?.checked).toBe(true);
      httpTesting.verify();
    });

    it('should roll back and toast when the check request fails', () => {
      const { store, httpTesting, errorSpy } = setup();
      const item = createMockShoppingListItem();
      hydrateWith(httpTesting, createMockShoppingListResponse({ items: [item] }));

      store.setChecked(item, true);
      expect(store.items()[0]?.checked).toBe(true);

      httpTesting
        .expectOne(`/api/shopping-list/items/${item.id}`)
        .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

      expect(store.items()[0]?.checked).toBe(false);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      httpTesting.verify();
    });
  });

  describe('refreshSilently', () => {
    it('should refetch without toggling the loading flag', () => {
      const { store, httpTesting } = setup();
      hydrateWith(
        httpTesting,
        createMockShoppingListResponse({ items: [createMockShoppingListItem({ name: 'Milk' })] })
      );

      store.refreshSilently();
      expect(store.loading()).toBe(false);

      flushFetch(
        httpTesting,
        createMockShoppingListResponse({ items: [createMockShoppingListItem({ name: 'Bread' })] })
      );
      expect(store.items()[0]?.name).toBe('Bread');
      httpTesting.verify();
    });

    it('should not fetch when the list was never loaded', () => {
      const { store, httpTesting } = setup();

      store.refreshSilently();

      expect(store.loading()).toBe(false);
      expect(store.items()).toEqual([]);
      httpTesting.verify();
    });

    it('should have ensureLoaded hydrate before the first load and refresh silently afterwards', () => {
      const { store, httpTesting } = setup();
      store.ensureLoaded();
      flushFetch(httpTesting);
      store.ensureLoaded();
      expect(store.loading()).toBe(false);
      flushFetch(httpTesting);
      httpTesting.verify();
    });
  });

  describe('manual item mutations', () => {
    it('should POST a manual item under the saving flag, toast success, and report the created item', () => {
      const { store, httpTesting, successSpy } = setup();
      const created = createMockShoppingListItem({ name: 'Sourdough loaf', isManual: true, aisle: 'bakery' });
      const onSuccess = vi.fn();

      store.createManualItem({
        anchorDate: localDate(0),
        name: 'Sourdough loaf',
        quantity: 1,
        unit: 'pcs',
        aisle: 'bakery',
        onSuccess,
      });
      expect(store.saving()).toBe(true);

      const req = httpTesting.expectOne('/api/shopping-list/items');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        anchorDate: localDate(0),
        name: 'Sourdough loaf',
        quantity: 1,
        unit: 'pcs',
        aisle: 'bakery',
      });
      req.flush(created);

      expect(store.saving()).toBe(false);
      expect(successSpy).toHaveBeenCalledWith('Added to your shopping list');
      expect(onSuccess).toHaveBeenCalledWith(created);
      httpTesting.verify();
    });

    it('should toast, expose the save error key, and clear the saving flag when creation fails', () => {
      const { store, httpTesting, errorSpy } = setup();

      store.createManualItem({
        anchorDate: localDate(0),
        name: 'Sourdough loaf',
        quantity: 1,
        unit: 'pcs',
        aisle: 'bakery',
      });
      httpTesting
        .expectOne('/api/shopping-list/items')
        .flush({ message: 'nope' }, { status: 400, statusText: 'Bad Request' });

      expect(store.saving()).toBe(false);
      expect(store.error()).toBe('ERRORS.SHOPPING_LIST_SAVE_FAILED');
      expect(errorSpy).toHaveBeenCalledTimes(1);
      httpTesting.verify();
    });

    it('should PATCH manual item edits under the saving flag', () => {
      const { store, httpTesting } = setup();
      const item = createMockShoppingListItem({ isManual: true });
      hydrateWith(httpTesting, createMockShoppingListResponse({ items: [item] }));

      store.updateManualItem({ id: item.id, name: 'Oat milk', quantity: 1, checked: true });
      expect(store.saving()).toBe(true);

      const req = httpTesting.expectOne(`/api/shopping-list/items/${item.id}`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({
        name: 'Oat milk',
        quantity: 1,
        unit: undefined,
        aisle: undefined,
        checked: true,
      });
      req.flush(createMockShoppingListItem({ isManual: true, name: 'Oat milk', checked: true }));

      expect(store.saving()).toBe(false);
      httpTesting.verify();
    });

    it('should DELETE a manual item and clear the saving flag', () => {
      const { store, httpTesting } = setup();
      const item = createMockShoppingListItem({ isManual: true });
      hydrateWith(httpTesting, createMockShoppingListResponse({ items: [item] }));
      const onSuccess = vi.fn();

      store.deleteManualItem({ id: item.id, onSuccess });
      expect(store.saving()).toBe(true);

      const req = httpTesting.expectOne(`/api/shopping-list/items/${item.id}`);
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'No Content' });

      expect(store.saving()).toBe(false);
      expect(onSuccess).toHaveBeenCalledTimes(1);
      httpTesting.verify();
    });

    it('should toast and expose the delete error key when deletion fails', () => {
      const { store, httpTesting, errorSpy } = setup();
      const item = createMockShoppingListItem({ isManual: true });
      hydrateWith(httpTesting, createMockShoppingListResponse({ items: [item] }));

      store.deleteManualItem({ id: item.id });
      httpTesting
        .expectOne(`/api/shopping-list/items/${item.id}`)
        .flush({ message: 'gone wrong' }, { status: 500, statusText: 'Server Error' });

      expect(store.saving()).toBe(false);
      expect(store.error()).toBe('ERRORS.SHOPPING_LIST_DELETE_FAILED');
      expect(errorSpy).toHaveBeenCalledTimes(1);
      httpTesting.verify();
    });
  });
});
