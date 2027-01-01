import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ZenToastService } from '@ui/toast';

import { createMockShoppingListItem, createMockShoppingListResponse, localDate } from '../testing/mock-shopping-list';
import { clearSelectedDatesStorage } from '../testing/selection-storage-cleanup';
import { ShoppingListStore } from './shopping-list.store';

/** The quick-bar editing lifecycle on the store: begin, cancel, and delete-driven cleanup. */
describe('ShoppingListStore editing', () => {
  afterEach(clearSelectedDatesStorage);

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const store = TestBed.inject(ShoppingListStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const toast = TestBed.inject(ZenToastService);
    return { store, httpTesting, successSpy: vi.spyOn(toast, 'success'), errorSpy: vi.spyOn(toast, 'error') };
  }

  it('should toast the item-updated key when a manual item edit succeeds', () => {
    const { store, httpTesting, successSpy } = setup();
    const item = createMockShoppingListItem({ isManual: true });
    store.hydrate();
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush(createMockShoppingListResponse({ items: [item] }));
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush([]);

    store.updateManualItem({ id: item.id, name: 'Oat milk' });
    httpTesting
      .expectOne(`/api/shopping-list/items/${item.id}`)
      .flush(createMockShoppingListItem({ isManual: true, name: 'Oat milk' }));

    expect(successSpy).toHaveBeenCalledWith('Item updated');
    httpTesting.verify();
  });

  it('should point the quick bar at an item and return it to add mode on cancel', () => {
    const { store } = setup();

    expect(store.editingManualItemId()).toBeNull();
    store.beginEditingManualItem('item-1');
    expect(store.editingManualItemId()).toBe('item-1');
    store.cancelEditingManualItem();
    expect(store.editingManualItemId()).toBeNull();
  });

  it('should return the quick bar to add mode when the edited item is deleted', () => {
    const { store, httpTesting } = setup();
    const item = createMockShoppingListItem({ isManual: true });
    store.hydrate();
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush(createMockShoppingListResponse({ items: [item] }));
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush([]);
    store.beginEditingManualItem(item.id);

    store.deleteManualItem({ id: item.id });
    httpTesting.expectOne(`/api/shopping-list/items/${item.id}`).flush(null, { status: 204, statusText: 'No Content' });

    expect(store.editingManualItemId()).toBeNull();
    httpTesting.verify();
  });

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

  it('should toast and clear the saving flag without setting load error when creation fails', () => {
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
    expect(store.error()).toBeNull();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    httpTesting.verify();
  });

  it('should PATCH manual item edits under the saving flag', () => {
    const { store, httpTesting } = setup();
    const item = createMockShoppingListItem({ isManual: true });
    store.hydrate();
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush(createMockShoppingListResponse({ items: [item] }));
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush([]);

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
    store.hydrate();
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush(createMockShoppingListResponse({ items: [item] }));
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush([]);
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

  it('should toast and clear the saving flag without setting load error when deletion fails', () => {
    const { store, httpTesting, errorSpy } = setup();
    const item = createMockShoppingListItem({ isManual: true });
    store.hydrate();
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush(createMockShoppingListResponse({ items: [item] }));
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush([]);

    store.deleteManualItem({ id: item.id });
    httpTesting
      .expectOne(`/api/shopping-list/items/${item.id}`)
      .flush({ message: 'gone wrong' }, { status: 500, statusText: 'Server Error' });

    expect(store.saving()).toBe(false);
    expect(store.error()).toBeNull();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    httpTesting.verify();
  });
});
