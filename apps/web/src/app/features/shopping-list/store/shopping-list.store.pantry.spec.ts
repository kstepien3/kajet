import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import type { PantryStaple } from '@kajet/shared-contracts';
import { ZenToastService } from '@ui/toast';

import {
  createMockPantryStaple,
  createMockShoppingListItem,
  createMockShoppingListResponse,
} from '../testing/mock-shopping-list';
import { clearSelectedDatesStorage } from '../testing/selection-storage-cleanup';
import { ShoppingListStore } from './shopping-list.store';

/** The Pantry Staple lifecycle on the store: CRUD plus `+ Add to list`, each with a silent re-fetch. */
describe('ShoppingListStore pantry staples', () => {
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

  function hydrate(
    store: InstanceType<typeof ShoppingListStore>,
    httpTesting: HttpTestingController,
    staples: PantryStaple[] = []
  ): void {
    store.hydrate();
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush(createMockShoppingListResponse());
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush(staples);
  }

  function flushSilentRefresh(httpTesting: HttpTestingController, staples: PantryStaple[] = []): void {
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush(createMockShoppingListResponse());
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush(staples);
  }

  it('should POST a new staple, toast success, and silently re-fetch list and pantry', () => {
    const { store, httpTesting, successSpy } = setup();
    hydrate(store, httpTesting);

    const saved = createMockPantryStaple({ name: 'Olive oil' });
    store.createStaple({ name: 'Olive oil', aisle: 'other', defaultQuantity: 1, defaultUnit: 'ml' });
    httpTesting.expectOne(req => req.method === 'POST' && req.url === '/api/pantry-staples').flush(saved);

    expect(successSpy).toHaveBeenCalledWith('Pantry staple added');
    flushSilentRefresh(httpTesting, [saved]);
    expect(store.pantryStaples()).toEqual([saved]);
    expect(store.saving()).toBe(false);
    httpTesting.verify();
  });

  it('should PATCH a staple edit and toast the update key', () => {
    const { store, httpTesting, successSpy } = setup();
    const staple = createMockPantryStaple({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' });
    hydrate(store, httpTesting, [staple]);

    store.updateStaple({ id: staple.id, name: 'Extra virgin', aisle: 'other', defaultQuantity: 2, defaultUnit: 'ml' });
    httpTesting
      .expectOne(req => req.method === 'PATCH' && req.url === `/api/pantry-staples/${staple.id}`)
      .flush({ ...staple, name: 'Extra virgin' });

    expect(successSpy).toHaveBeenCalledWith('Pantry staple updated');
    flushSilentRefresh(httpTesting);
    httpTesting.verify();
  });

  it('should DELETE a staple with a 204 and toast the delete key', () => {
    const { store, httpTesting, successSpy } = setup();
    const staple = createMockPantryStaple();
    hydrate(store, httpTesting, [staple]);

    store.deleteStaple({ id: staple.id });
    httpTesting
      .expectOne(req => req.method === 'DELETE' && req.url === `/api/pantry-staples/${staple.id}`)
      .flush(null, {
        status: 204,
        statusText: 'No Content',
      });

    expect(successSpy).toHaveBeenCalledWith('Pantry staple deleted');
    flushSilentRefresh(httpTesting);
    httpTesting.verify();
  });

  it('should POST add-to-list with the anchor date and toast the staple name', () => {
    const { store, httpTesting, successSpy } = setup();
    const staple = createMockPantryStaple({ isLow: false });
    hydrate(store, httpTesting, [staple]);

    const anchorDate = store.anchorDate();
    store.addStapleToList({ id: staple.id, anchorDate });
    httpTesting
      .expectOne(req => req.method === 'POST' && req.url === `/api/pantry-staples/${staple.id}/add-to-list`)
      .flush({ ...staple, isLow: true });

    expect(successSpy).toHaveBeenCalledWith(`Added “${staple.name}” to your shopping list`);
    flushSilentRefresh(httpTesting);
    httpTesting.verify();
  });

  it('should report the create failure without blanking the loaded list', () => {
    const { store, httpTesting, errorSpy } = setup();
    hydrate(store, httpTesting);

    store.createStaple({ name: 'Olive oil', aisle: 'other', defaultQuantity: 1, defaultUnit: 'ml' });
    httpTesting
      .expectOne(req => req.method === 'POST' && req.url === '/api/pantry-staples')
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

    expect(errorSpy).toHaveBeenCalledWith('Could not save the shopping list change. Please try again.');
    expect(store.saving()).toBe(false);
    expect(store.error()).toBeNull();
    httpTesting.verify();
  });

  it('should re-fetch after checking a pantry-linked item to refresh its last-bought state', () => {
    const { store, httpTesting } = setup();
    const staple = createMockPantryStaple();
    const linked = createMockShoppingListItem({ pantryStapleId: staple.id });
    hydrate(store, httpTesting, [staple]);

    store.setChecked(linked, true);
    httpTesting
      .expectOne(req => req.method === 'PATCH' && req.url === `/api/shopping-list/items/${linked.id}`)
      .flush(linked);

    flushSilentRefresh(httpTesting);
    httpTesting.verify();
  });

  it('should not re-fetch after checking a plain item without a pantry staple', () => {
    const { store, httpTesting } = setup();
    hydrate(store, httpTesting);

    const plain = createMockShoppingListItem({ pantryStapleId: null });
    store.setChecked(plain, true);
    httpTesting
      .expectOne(req => req.method === 'PATCH' && req.url === `/api/shopping-list/items/${plain.id}`)
      .flush(plain);

    httpTesting.verify();
  });
});
