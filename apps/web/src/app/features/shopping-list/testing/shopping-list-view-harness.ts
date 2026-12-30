import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';

import type { PantryStaple, ShoppingItemSource, ShoppingListItem, ShoppingListResponse } from '@kajet/shared-contracts';

import ShoppingListView from '../shopping-list';
import { ShoppingListStore } from '../store/shopping-list.store';
import { selectedDatesKey } from '../store/shopping-list.store.selection';
import { createMockShoppingListResponse, localDate } from './mock-shopping-list';

export interface ShoppingListViewOptions {
  items?: ShoppingListItem[];
  plannedMealsCount?: number;
  dayMealCounts?: Record<string, number>;
  staples?: PantryStaple[];
  failListRequest?: boolean;
  /** Pre-seeds the persisted selection before the store instantiates. */
  storedSelection?: readonly string[];
}

export interface ShoppingListViewSetup {
  fixture: ComponentFixture<ShoppingListView>;
  el: HTMLElement;
  httpTesting: HttpTestingController;
  store: InstanceType<typeof ShoppingListStore>;
  flushFetch(response?: ShoppingListResponse, staples?: PantryStaple[]): void;
}

function createFlushFetch(httpTesting: HttpTestingController, staples: PantryStaple[]) {
  return (response = createMockShoppingListResponse(), nextStaples: PantryStaple[] = staples): void => {
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list').flush(response);
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush(nextStaples);
  };
}

function initialListResponse(options: ShoppingListViewOptions): ShoppingListResponse {
  return createMockShoppingListResponse({
    items: options.items ?? [],
    ...(options.plannedMealsCount !== undefined ? { plannedMealsCount: options.plannedMealsCount } : {}),
    ...(options.dayMealCounts !== undefined ? { dayMealCounts: options.dayMealCounts } : {}),
  });
}

/** Types the fixture's `any`-typed root element without an `as` assertion (production rule). */
function rootElementOf(fixture: { nativeElement: unknown }): HTMLElement {
  const node = fixture.nativeElement;
  if (!(node instanceof HTMLElement)) {
    throw new TypeError('Shopping List fixture root is not an HTMLElement');
  }
  return node;
}

export function setupShoppingListView(options: ShoppingListViewOptions = {}): ShoppingListViewSetup {
  TestBed.configureTestingModule({
    imports: [ShoppingListView],
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });

  if (options.storedSelection) {
    window.localStorage.setItem(selectedDatesKey(localDate(0)), JSON.stringify([...options.storedSelection]));
  }

  const fixture = TestBed.createComponent(ShoppingListView);
  const httpTesting = TestBed.inject(HttpTestingController);
  const store = TestBed.inject(ShoppingListStore);
  const flushFetch = createFlushFetch(httpTesting, options.staples ?? []);

  if (options.failListRequest) {
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/pantry-staples').flush([]);
    httpTesting
      .expectOne(req => req.method === 'GET' && req.url === '/api/shopping-list')
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
  } else {
    flushFetch(initialListResponse(options), options.staples);
  }

  return { fixture, el: rootElementOf(fixture), httpTesting, store, flushFetch };
}

export function makeSource(overrides: Partial<ShoppingItemSource> = {}): ShoppingItemSource {
  return {
    kind: 'recipe',
    label: 'Monday dinner',
    quantity: 500,
    unit: 'g',
    ...overrides,
  };
}

export const SOURCE_ITEM_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
