import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ZenToastService } from '@ui/toast';

import { createMockCompoundEntry, createMockMealPlanEntry } from '../testing/mock-meal-plan-entry';
import { MealPlanStore } from './meal-plan.store';

describe('MealPlanStore.swapEntry', () => {
  const newRecipeId = '99999999-9999-4999-8999-999999999999';

  function setupSwap() {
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

  /** The week GET always carries `?weekStart=`, so match on method+URL instead of the bare path. */
  function expectWeekGet(httpTesting: HttpTestingController) {
    return httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans');
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should PATCH the swap with reset Eat Portions and Eating Out while preserving cookPortions', () => {
    const { store, httpTesting, successSpy } = setupSwap();
    const entry = createMockMealPlanEntry({
      id: '11111111-1111-4111-8111-111111111111',
      cookPortions: 2.5,
      eatPortions: 150,
      eatUnit: 'g',
      eatingOut: true,
    });

    store.loadWeek('2026-12-14');
    expectWeekGet(httpTesting).flush([entry]);

    const swapped = createMockMealPlanEntry({
      id: entry.id,
      recipeId: newRecipeId,
      cookPortions: 2.5,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      computedMacros: { kcal: 410, proteinG: 18, carbsG: 44, fatG: 19 },
    });
    const onSuccess = vi.fn();

    store.swapEntry({ id: entry.id, recipeId: newRecipeId, title: 'Shakshuka with Feta', onSuccess });

    const req = httpTesting.expectOne(`/api/meal-plans/${entry.id}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      recipeId: newRecipeId,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
    });
    req.flush(swapped);

    expect(store.dayEntries('2026-12-14')).toEqual([swapped]);
    expect(successSpy).toHaveBeenCalledWith('Swapped to “Shakshuka with Feta”');
    expect(onSuccess).toHaveBeenCalledWith(swapped);
    httpTesting.verify();
  });

  it('should clear components and customLabel when converting a Compound Meal to a Recipe', () => {
    const { store, httpTesting } = setupSwap();
    const compound = createMockCompoundEntry({ eatingOut: true });

    store.loadWeek('2026-12-14');
    expectWeekGet(httpTesting).flush([compound]);

    const swapped = createMockMealPlanEntry({
      id: compound.id,
      recipeId: newRecipeId,
      entryKind: 'recipe',
      cookPortions: compound.cookPortions,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      customLabel: null,
      components: null,
      computedMacros: { kcal: 480, proteinG: 30, carbsG: 40, fatG: 22 },
    });

    store.swapEntry({ id: compound.id, recipeId: newRecipeId, title: 'Beef goulash, plated' });

    const req = httpTesting.expectOne(`/api/meal-plans/${compound.id}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      recipeId: newRecipeId,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
      components: null,
      customLabel: null,
    });
    req.flush(swapped);

    expect(store.dayEntries('2026-12-14')).toEqual([swapped]);
    httpTesting.verify();
  });

  it('should toast an error and keep the entry unchanged when the swap fails', () => {
    const { store, httpTesting, errorSpy } = setupSwap();
    const entry = createMockMealPlanEntry();

    store.loadWeek('2026-12-14');
    expectWeekGet(httpTesting).flush([entry]);

    store.swapEntry({ id: entry.id, recipeId: newRecipeId, title: 'Shakshuka with Feta' });
    httpTesting
      .expectOne(`/api/meal-plans/${entry.id}`)
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

    expect(store.dayEntries('2026-12-14')).toEqual([entry]);
    expect(errorSpy).toHaveBeenCalledWith('Could not save the meal change. Please try again.');
    httpTesting.verify();
  });

  it('should confirm the swapped entry as the rollback target for later stepper changes', () => {
    vi.useFakeTimers();
    const { store, httpTesting } = setupSwap();
    const entry = createMockMealPlanEntry({ id: '11111111-1111-4111-8111-111111111111' });

    store.loadWeek('2026-12-14');
    expectWeekGet(httpTesting).flush([entry]);

    const swapped = createMockMealPlanEntry({
      id: entry.id,
      recipeId: newRecipeId,
      eatPortions: 1,
      eatUnit: 'portion',
      eatingOut: false,
    });
    store.swapEntry({ id: entry.id, recipeId: newRecipeId, title: 'Shakshuka with Feta' });
    httpTesting.expectOne(`/api/meal-plans/${entry.id}`).flush(swapped);

    store.stepCookPortions(entry.id, 1);
    vi.advanceTimersByTime(300);
    httpTesting
      .expectOne(`/api/meal-plans/${entry.id}`)
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

    expect(store.dayEntries('2026-12-14')).toEqual([swapped]);
    httpTesting.verify();
  });
});
