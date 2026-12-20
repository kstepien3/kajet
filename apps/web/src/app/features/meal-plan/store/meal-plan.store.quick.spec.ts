import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { createMockMealPlanEntry } from '../testing/mock-meal-plan-entry';
import { MealPlanStore } from './meal-plan.store';

function createQuickEntry(overrides = {}) {
  return createMockMealPlanEntry({
    id: '99999999-9999-4999-8999-999999999999',
    recipeId: null,
    entryKind: 'quick',
    slot: 'snack_other',
    customLabel: 'Protein bar',
    quickMacros: { kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 },
    computedMacros: { kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 },
    ...overrides,
  });
}

describe('MealPlanStore quick entries', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const store = TestBed.inject(MealPlanStore);
    const httpTesting = TestBed.inject(HttpTestingController);

    return { store, httpTesting };
  }

  function expectWeekGet(httpTesting: HttpTestingController) {
    return httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans');
  }

  describe('addQuickMeal', () => {
    it('should POST quickMacros with the saveQuickAsProduct flag and append the entry', () => {
      const { store, httpTesting } = setup();
      const created = createQuickEntry();

      store.addQuickMeal({
        planDate: '2026-12-14',
        slot: 'snack_other',
        quickMacros: { kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 },
        customLabel: 'Protein bar',
        saveQuickAsProduct: true,
      });

      const req = httpTesting.expectOne('/api/meal-plans');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        planDate: '2026-12-14',
        slot: 'snack_other',
        quickMacros: { kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 },
        customLabel: 'Protein bar',
        cookPortions: 1,
        eatPortions: 1,
        eatUnit: 'portion',
        eatingOut: false,
        saveQuickAsProduct: true,
      });
      req.flush(created);

      expect(store.entries()).toEqual([created]);
      httpTesting.verify();
    });

    it('should default saveQuickAsProduct to false and omit a blank customLabel', () => {
      const { store, httpTesting } = setup();

      store.addQuickMeal({
        planDate: '2026-12-14',
        slot: 'snack_other',
        quickMacros: { kcal: 135, proteinG: 3, carbsG: 18, fatG: 5 },
      });

      const req = httpTesting.expectOne('/api/meal-plans');
      expect(req.request.body.saveQuickAsProduct).toBe(false);
      expect(req.request.body.customLabel).toBeUndefined();
      req.flush(createQuickEntry({ customLabel: null }));
      httpTesting.verify();
    });

    it('should keep the plan untouched and report failure when the POST fails', () => {
      const { store, httpTesting } = setup();

      store.addQuickMeal({
        planDate: '2026-12-14',
        slot: 'snack_other',
        quickMacros: { kcal: 100, proteinG: 5, carbsG: 10, fatG: 3 },
      });

      httpTesting.expectOne('/api/meal-plans').flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

      expect(store.entries()).toEqual([]);
      httpTesting.verify();
    });
  });

  describe('updateQuickMacros', () => {
    it('should optimistically PATCH quickMacros and confirm the server snapshot', () => {
      const { store, httpTesting } = setup();
      const entry = createQuickEntry();

      store.loadWeek('2026-12-14');
      expectWeekGet(httpTesting).flush([entry]);

      const edited = { kcal: 250, proteinG: 22, carbsG: 20, fatG: 8 };
      store.updateQuickMacros(entry.id, edited);

      expect(store.entries()[0]?.quickMacros).toEqual(edited);
      expect(store.entries()[0]?.computedMacros).toEqual(edited);

      const req = httpTesting.expectOne(`/api/meal-plans/${entry.id}`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ quickMacros: edited });
      req.flush(createQuickEntry({ quickMacros: edited, computedMacros: edited }));

      expect(store.entries()[0]?.quickMacros).toEqual(edited);
      httpTesting.verify();
    });

    it('should roll back to the confirmed snapshot when the PATCH fails', () => {
      const { store, httpTesting } = setup();
      const entry = createQuickEntry();

      store.loadWeek('2026-12-14');
      expectWeekGet(httpTesting).flush([entry]);

      store.updateQuickMacros(entry.id, { kcal: 999, proteinG: 1, carbsG: 1, fatG: 1 });
      expect(store.entries()[0]?.quickMacros?.kcal).toBe(999);

      httpTesting
        .expectOne(`/api/meal-plans/${entry.id}`)
        .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

      expect(store.entries()[0]?.quickMacros).toEqual(entry.quickMacros);
      expect(store.entries()[0]?.computedMacros).toEqual(entry.computedMacros);
      httpTesting.verify();
    });

    it('should ignore edits for entries that are not quick entries', () => {
      const { store, httpTesting } = setup();
      const recipeEntry = createMockMealPlanEntry();

      store.loadWeek('2026-12-14');
      expectWeekGet(httpTesting).flush([recipeEntry]);

      store.updateQuickMacros(recipeEntry.id, { kcal: 1, proteinG: 1, carbsG: 1, fatG: 1 });

      expect(store.entries()).toEqual([recipeEntry]);
      httpTesting.verify();
    });
  });

  describe('selected day', () => {
    it('should expose the selected day entries for the MacroFooter', () => {
      const { store, httpTesting } = setup();
      const quick = createQuickEntry();
      const breakfast = createMockMealPlanEntry({ id: '88888888-8888-4888-8888-888888888888' });

      store.loadWeek('2026-12-14');
      expectWeekGet(httpTesting).flush([quick, breakfast]);

      expect(store.selectedDayEntries()).toEqual([]);

      store.setSelectedDate('2026-12-14');
      expect(store.selectedDayEntries().map(item => item.id)).toEqual([breakfast.id, quick.id]);

      store.setSelectedDate('2026-12-15');
      expect(store.selectedDayEntries()).toEqual([]);
      httpTesting.verify();
    });
  });

  describe('dayMacros', () => {
    it('should count quick entries by their snapshotted macros', () => {
      const { store, httpTesting } = setup();
      const quick = createQuickEntry();

      store.loadWeek('2026-12-14');
      expectWeekGet(httpTesting).flush([quick]);

      expect(store.dayMacros('2026-12-14', {})).toEqual({ kcal: 210, proteinG: 20, carbsG: 18, fatG: 7 });
      httpTesting.verify();
    });
  });
});
