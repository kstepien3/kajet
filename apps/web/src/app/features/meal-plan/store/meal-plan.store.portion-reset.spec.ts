import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import type { MealPlanEntryResponse } from '@kajet/shared-contracts';
import { ZenToastService } from '@ui/toast';

import { createMockMealPlanEntry } from '../testing/mock-meal-plan-entry';
import { MealPlanStore } from './meal-plan.store';

describe('MealPlanStore resetEatToPortion', () => {
  function setup(overrides: Partial<MealPlanEntryResponse> = {}) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const store = TestBed.inject(MealPlanStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const toast = TestBed.inject(ZenToastService);
    const entry = createMockMealPlanEntry({ eatPortions: 2, eatUnit: 'portion', ...overrides });

    store.loadWeek('2026-12-14');
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans').flush([entry]);

    vi.useFakeTimers();

    return { store, httpTesting, entry, errorSpy: vi.spyOn(toast, 'error') };
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should cancel a pending stepper PATCH and send the reset immediately', () => {
    const { store, httpTesting, entry } = setup();

    store.stepEatPortions(entry.id, 1);
    store.resetEatToPortion(entry.id);

    const reset = httpTesting.expectOne(req => req.method === 'PATCH' && req.url === `/api/meal-plans/${entry.id}`);
    expect(reset.request.body).toEqual({ eatPortions: 1, eatUnit: 'portion' });
    reset.flush({ ...entry, eatPortions: 1, eatUnit: 'portion' });

    vi.advanceTimersByTime(600);
    expect(httpTesting.match(() => true).length).toBe(0);
    expect(store.dayEntries('2026-12-14')[0]).toMatchObject({ eatPortions: 1, eatUnit: 'portion' });
    httpTesting.verify();
  });

  it('should not send a PATCH when the entry already eats exactly one portion', () => {
    const { store, httpTesting } = setup({ eatPortions: 1 });

    store.resetEatToPortion(store.dayEntries('2026-12-14')[0].id);

    vi.advanceTimersByTime(600);
    expect(httpTesting.match(() => true).length).toBe(0);
    httpTesting.verify();
  });

  it('should roll back to server state and toast when the reset PATCH fails', () => {
    const { store, httpTesting, entry, errorSpy } = setup();

    store.resetEatToPortion(entry.id);
    httpTesting
      .expectOne(`/api/meal-plans/${entry.id}`)
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

    expect(store.dayEntries('2026-12-14')).toEqual([entry]);
    expect(errorSpy).toHaveBeenCalledWith('Could not save the meal change. Please try again.');
    httpTesting.verify();
  });
});
