import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ZenToastService } from '@ui/toast';

import { createMockShoppingListItem, createMockShoppingListResponse } from '../testing/mock-shopping-list';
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
    return { store, httpTesting, successSpy: vi.spyOn(toast, 'success') };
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
});
