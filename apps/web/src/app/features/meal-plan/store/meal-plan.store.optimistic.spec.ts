import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ZenToastService } from '@ui/toast';

import { createMockMealPlanEntry } from '../testing/mock-meal-plan-entry';
import { MealPlanStore } from './meal-plan.store';

describe('MealPlanStore optimistic mutations', () => {
  const entry = createMockMealPlanEntry({ cookPortions: 2, eatPortions: 1, eatUnit: 'portion' });

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const store = TestBed.inject(MealPlanStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const toast = TestBed.inject(ZenToastService);
    const errorSpy = vi.spyOn(toast, 'error');
    const successSpy = vi.spyOn(toast, 'success');

    store.loadWeek('2026-12-14');
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans').flush([entry]);

    vi.useFakeTimers();

    return { store, httpTesting, toast, errorSpy, successSpy };
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  function current(store: InstanceType<typeof MealPlanStore>) {
    return store.dayEntries('2026-12-14')[0];
  }

  it('should coalesce a burst of stepper taps into ONE trailing PATCH with the latest state', () => {
    const { store, httpTesting } = setup();

    store.stepCookPortions(entry.id, 1);
    store.stepCookPortions(entry.id, 1);
    store.stepCookPortions(entry.id, 1);

    expect(current(store).cookPortions).toBe(3.5);

    vi.advanceTimersByTime(299);
    expect(httpTesting.match(() => true).length).toBe(0);

    vi.advanceTimersByTime(1);
    const req = httpTesting.expectOne(`/api/meal-plans/${entry.id}`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ cookPortions: 3.5 });
    req.flush({ ...entry, cookPortions: 3.5 });

    expect(current(store).cookPortions).toBe(3.5);
    httpTesting.verify();
  });

  it('should restart the debounce window on every tap within the burst', () => {
    const { store, httpTesting } = setup();

    store.stepCookPortions(entry.id, 1);
    vi.advanceTimersByTime(200);
    store.stepCookPortions(entry.id, 1);
    vi.advanceTimersByTime(200);
    expect(httpTesting.match(() => true).length).toBe(0);

    vi.advanceTimersByTime(100);
    const req = httpTesting.expectOne(`/api/meal-plans/${entry.id}`);
    expect(req.request.body).toEqual({ cookPortions: 3 });
    req.flush({ ...entry, cookPortions: 3 });
    httpTesting.verify();
  });

  it('should roll back to server state and toast on PATCH failure', () => {
    const { store, httpTesting, errorSpy } = setup();

    store.stepCookPortions(entry.id, 1);
    expect(current(store).cookPortions).toBe(2.5);

    vi.advanceTimersByTime(300);
    httpTesting
      .expectOne(`/api/meal-plans/${entry.id}`)
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

    expect(current(store).cookPortions).toBe(2);
    expect(errorSpy).toHaveBeenCalledWith('Could not save the meal change. Please try again.');
    httpTesting.verify();
  });

  it('should clamp cookPortions at the 0.5 minimum and never send a no-op PATCH', () => {
    const { store, httpTesting } = setup();

    store.stepCookPortions(entry.id, -1);
    store.stepCookPortions(entry.id, -1);
    store.stepCookPortions(entry.id, -1);
    expect(current(store).cookPortions).toBe(0.5);

    vi.advanceTimersByTime(300);
    httpTesting.expectOne(`/api/meal-plans/${entry.id}`).flush({ ...entry, cookPortions: 0.5 });

    store.stepCookPortions(entry.id, -1);
    store.stepCookPortions(entry.id, -1);
    expect(current(store).cookPortions).toBe(0.5);

    vi.advanceTimersByTime(600);
    httpTesting.verify();
  });

  it('should step Eat Portions by the direct eatUnit step (0.5 portion, clamped at minimum)', () => {
    const { store, httpTesting } = setup();

    store.stepEatPortions(entry.id, 1);
    expect(current(store).eatPortions).toBe(1.5);

    vi.advanceTimersByTime(300);
    httpTesting.expectOne(`/api/meal-plans/${entry.id}`).flush({ ...entry, eatPortions: 1.5 });

    store.stepEatPortions(entry.id, -1);
    store.stepEatPortions(entry.id, -1);
    store.stepEatPortions(entry.id, -1);
    expect(current(store).eatPortions).toBe(0.5);

    vi.advanceTimersByTime(300);
    httpTesting.expectOne(`/api/meal-plans/${entry.id}`).flush({ ...entry, eatPortions: 0.5 });
    httpTesting.verify();
  });

  it('should step gram Eat Portions by 50 and clamp at the 50 g minimum', () => {
    const { store, httpTesting } = setup();
    const gramEntry = createMockMealPlanEntry({
      id: '99999999-9999-4999-8999-999999999999',
      eatUnit: 'g',
      eatPortions: 340,
    });

    store.loadWeek('2026-12-14');
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans').flush([gramEntry]);

    store.stepEatPortions(gramEntry.id, 1);
    expect(store.dayEntries('2026-12-14')[0].eatPortions).toBe(390);

    vi.advanceTimersByTime(300);
    httpTesting.expectOne(`/api/meal-plans/${gramEntry.id}`).flush({ ...gramEntry, eatPortions: 390 });

    for (let tap = 0; tap < 10; tap += 1) {
      store.stepEatPortions(gramEntry.id, -1);
    }
    expect(store.dayEntries('2026-12-14')[0].eatPortions).toBe(50);

    vi.advanceTimersByTime(300);
    httpTesting.expectOne(`/api/meal-plans/${gramEntry.id}`).flush({ ...gramEntry, eatPortions: 50 });
    httpTesting.verify();
  });

  it('should coalesce cook and eat taps into ONE PATCH carrying both fields', () => {
    const { store, httpTesting } = setup();

    store.stepCookPortions(entry.id, 1);
    store.stepEatPortions(entry.id, 1);

    expect(current(store)).toMatchObject({ cookPortions: 2.5, eatPortions: 1.5 });

    vi.advanceTimersByTime(300);
    const req = httpTesting.expectOne(`/api/meal-plans/${entry.id}`);
    expect(req.request.body).toEqual({ cookPortions: 2.5, eatPortions: 1.5 });
    req.flush({ ...entry, cookPortions: 2.5, eatPortions: 1.5 });
    httpTesting.verify();
  });

  it('should send a follow-up PATCH when taps land while a request is in flight', () => {
    const { store, httpTesting } = setup();

    store.stepCookPortions(entry.id, 1);
    vi.advanceTimersByTime(300);
    const first = httpTesting.expectOne(`/api/meal-plans/${entry.id}`);

    store.stepCookPortions(entry.id, 1);
    expect(current(store).cookPortions).toBe(3);

    first.flush({ ...entry, cookPortions: 2.5 });

    vi.advanceTimersByTime(300);
    const second = httpTesting.expectOne(`/api/meal-plans/${entry.id}`);
    expect(second.request.body).toEqual({ cookPortions: 3 });
    second.flush({ ...entry, cookPortions: 3 });

    expect(current(store).cookPortions).toBe(3);
    httpTesting.verify();
  });

  it('should optimistically toggle Eating Out and persist it via PATCH', () => {
    const { store, httpTesting } = setup();

    store.toggleEatingOut(entry.id, true);
    expect(current(store).eatingOut).toBe(true);

    vi.advanceTimersByTime(300);
    const req = httpTesting.expectOne(`/api/meal-plans/${entry.id}`);
    expect(req.request.body).toEqual({ eatingOut: true });
    req.flush({ ...entry, eatingOut: true });

    store.toggleEatingOut(entry.id, true);
    vi.advanceTimersByTime(600);
    httpTesting.verify();
  });

  it('should set eat unit and converted amount atomically', () => {
    const { store, httpTesting } = setup();

    store.setEatUnit(entry.id, 'g', 340);
    expect(current(store)).toMatchObject({ eatUnit: 'g', eatPortions: 340 });

    vi.advanceTimersByTime(300);
    const req = httpTesting.expectOne(`/api/meal-plans/${entry.id}`);
    expect(req.request.body).toEqual({ eatUnit: 'g', eatPortions: 340 });
    req.flush({ ...entry, eatUnit: 'g', eatPortions: 340 });
    httpTesting.verify();
  });

  it('should cancel the pending PATCH when the entry is removed mid-burst', () => {
    const { store, httpTesting, successSpy } = setup();

    store.stepCookPortions(entry.id, 1);
    store.removeEntry(entry.id);

    vi.advanceTimersByTime(600);
    const req = httpTesting.expectOne(`/api/meal-plans/${entry.id}`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(store.dayEntries('2026-12-14')).toEqual([]);
    expect(successSpy).toHaveBeenCalled();
    httpTesting.verify();
  });
});
