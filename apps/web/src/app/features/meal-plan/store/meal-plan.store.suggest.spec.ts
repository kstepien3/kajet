import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ZenToastService } from '@ui/toast';

import { createMockMealPlanEntry } from '../testing/mock-meal-plan-entry';
import { MealPlanStore } from './meal-plan.store';

describe('MealPlanStore.applySuggestedDay', () => {
  const existingBreakfast = createMockMealPlanEntry({ id: '11111111-1111-4111-8111-111111111111', slot: 'breakfast' });
  const existingLunch = createMockMealPlanEntry({
    id: '22222222-2222-4222-8222-222222222222',
    slot: 'lunch_dinner',
    planDate: '2026-12-15',
  });
  const appliedBreakfast = createMockMealPlanEntry({
    id: '33333333-3333-4333-8333-333333333333',
    slot: 'breakfast',
    recipeId: '44444444-4444-4444-8444-444444444444',
  });
  const appliedLunch = createMockMealPlanEntry({
    id: '55555555-5555-4555-8555-555555555555',
    slot: 'lunch_dinner',
    recipeId: '66666666-6666-4666-8666-666666666666',
    computedMacros: { kcal: 510, proteinG: 42, carbsG: 54, fatG: 13 },
  });

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const store = TestBed.inject(MealPlanStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const toast = TestBed.inject(ZenToastService);

    return {
      store,
      httpTesting,
      successSpy: vi.spyOn(toast, 'success'),
      errorSpy: vi.spyOn(toast, 'error'),
    };
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Loads the 2026-12-14 ISO week so `applySuggestedDay` reconciles the store state. */
  function loadWeek(httpTesting: HttpTestingController, entries = [existingBreakfast, existingLunch]) {
    const store = TestBed.inject(MealPlanStore);
    store.loadWeek('2026-12-14');
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans').flush(entries);
    return store;
  }

  it('should replace the applied date slice with the server-returned entries', () => {
    const { store, httpTesting } = setup();
    loadWeek(httpTesting);

    const onSuccess = vi.fn();
    store.applySuggestedDay({
      planDate: '2026-12-14',
      mode: 'replace',
      picks: [
        { slot: 'breakfast', recipeId: '44444444-4444-4444-8444-444444444444' },
        { slot: 'lunch_dinner', recipeId: '66666666-6666-4666-8666-666666666666' },
      ],
      onSuccess,
    });

    const req = httpTesting.expectOne('/api/meal-plans/suggestions/day/apply');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      planDate: '2026-12-14',
      mode: 'replace',
      picks: [
        { slot: 'breakfast', recipeId: '44444444-4444-4444-8444-444444444444' },
        { slot: 'lunch_dinner', recipeId: '66666666-6666-4666-8666-666666666666' },
      ],
    });
    req.flush([appliedBreakfast, appliedLunch]);

    expect(store.dayEntries('2026-12-14')).toEqual([appliedBreakfast, appliedLunch]);
    // The untouched neighbouring day must survive the slice replacement.
    expect(store.dayEntries('2026-12-15')).toEqual([existingLunch]);
    expect(onSuccess).toHaveBeenCalledWith([appliedBreakfast, appliedLunch]);
    httpTesting.verify();
  });

  it('should toast a localized success message when the apply succeeds', () => {
    const { store, httpTesting, successSpy } = setup();
    loadWeek(httpTesting);

    store.applySuggestedDay({
      planDate: '2026-12-14',
      mode: 'fill_empty',
      picks: [{ slot: 'breakfast', recipeId: '44444444-4444-4444-8444-444444444444' }],
    });

    httpTesting.expectOne('/api/meal-plans/suggestions/day/apply').flush([appliedBreakfast]);

    expect(successSpy).toHaveBeenCalledWith('Suggested day applied');
    httpTesting.verify();
  });

  it('should confirm the applied entries as rollback targets for later stepper changes', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setup();
    loadWeek(httpTesting);

    store.applySuggestedDay({
      planDate: '2026-12-14',
      mode: 'replace',
      picks: [{ slot: 'breakfast', recipeId: '44444444-4444-4444-8444-444444444444' }],
    });
    httpTesting.expectOne('/api/meal-plans/suggestions/day/apply').flush([appliedBreakfast]);

    store.stepCookPortions(appliedBreakfast.id, 1);
    vi.advanceTimersByTime(300);
    httpTesting
      .expectOne(`/api/meal-plans/${appliedBreakfast.id}`)
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

    // Rollback lands on the applied server snapshot, not on the pre-apply entry.
    expect(store.dayEntries('2026-12-14')).toEqual([appliedBreakfast]);
    httpTesting.verify();
  });

  it('should toast an error, call onError, and keep state untouched when the apply fails', () => {
    const { store, httpTesting, errorSpy, successSpy } = setup();
    loadWeek(httpTesting);

    const onError = vi.fn();
    store.applySuggestedDay({
      planDate: '2026-12-14',
      mode: 'replace',
      picks: [{ slot: 'breakfast', recipeId: '44444444-4444-4444-8444-444444444444' }],
      onError,
    });
    httpTesting
      .expectOne('/api/meal-plans/suggestions/day/apply')
      .flush({ message: 'nope' }, { status: 404, statusText: 'Not Found' });

    expect(store.dayEntries('2026-12-14')).toEqual([existingBreakfast]);
    expect(errorSpy).toHaveBeenCalledWith('Could not apply the suggested day');
    expect(onError).toHaveBeenCalledTimes(1);
    expect(successSpy).not.toHaveBeenCalled();
    httpTesting.verify();
  });

  it('should skip the state reconciliation when the applied date is outside the loaded week', () => {
    const { store, httpTesting, successSpy } = setup();
    loadWeek(httpTesting);

    store.applySuggestedDay({
      planDate: '2026-12-21',
      mode: 'replace',
      picks: [{ slot: 'breakfast', recipeId: '44444444-4444-4444-8444-444444444444' }],
    });
    httpTesting.expectOne('/api/meal-plans/suggestions/day/apply').flush([appliedBreakfast]);

    expect(store.dayEntries('2026-12-14')).toEqual([existingBreakfast]);
    expect(successSpy).toHaveBeenCalledWith('Suggested day applied');
    httpTesting.verify();
  });
});
