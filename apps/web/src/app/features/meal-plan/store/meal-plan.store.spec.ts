import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';
import { ShoppingListStore } from '@/features/shopping-list';

import {
  createMockCompoundEntry,
  createMockDeletedRecipeEntry,
  createMockMealPlanEntry,
} from '../testing/mock-meal-plan-entry';
import { MealPlanStore } from './meal-plan.store';

describe('MealPlanStore', () => {
  const oatmeal = createMockMealPlanEntry({ id: '11111111-1111-4111-8111-111111111111' });
  const shakshuka = createMockMealPlanEntry({
    id: '22222222-2222-4222-8222-222222222222',
    slot: 'lunch_dinner',
    planDate: '2026-12-15',
    computedMacros: { kcal: 510, proteinG: 42, carbsG: 54, fatG: 13 },
  });
  const deleted = createMockDeletedRecipeEntry({ id: '33333333-3333-4333-8333-333333333333', slot: 'supper' });

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const store = TestBed.inject(MealPlanStore);
    const httpTesting = TestBed.inject(HttpTestingController);

    return { store, httpTesting };
  }

  /** The week GET always carries `?weekStart=`, so match on method+URL instead of the bare path. */
  function expectWeekGet(httpTesting: HttpTestingController) {
    return httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans');
  }

  describe('loadWeek', () => {
    it('should GET the ISO week and expose per-day selectors', () => {
      const { store, httpTesting } = setup();

      store.loadWeek('2026-12-14');
      expect(store.isLoading()).toBe(true);

      const req = expectWeekGet(httpTesting);
      expect(req.request.params.get('weekStart')).toBe('2026-12-14');
      // Server order: date asc, then slot chronology — snack lands mid-array to prove re-sorting.
      req.flush([oatmeal, deleted, shakshuka]);

      expect(store.weekStart()).toBe('2026-12-14');
      expect(store.isLoading()).toBe(false);
      expect(store.error()).toBeNull();
      expect(store.dayEntries('2026-12-14')).toEqual([oatmeal, deleted]);
      expect(store.dayEntries('2026-12-15')).toEqual([shakshuka]);
      expect(store.dayEntries('2026-12-16')).toEqual([]);
      expect(store.dayMacros('2026-12-14', {})).toEqual({ kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 });
      httpTesting.verify();
    });

    it('should sort a day by Meal Slot chronology regardless of server array order', () => {
      const { store, httpTesting } = setup();
      const snack = createMockMealPlanEntry({ id: '44444444-4444-4444-8444-444444444444', slot: 'snack_other' });

      store.loadWeek('2026-12-14');
      expectWeekGet(httpTesting).flush([snack, oatmeal, deleted]);

      expect(store.dayEntries('2026-12-14').map(entry => entry.slot)).toEqual(['breakfast', 'supper', 'snack_other']);
      httpTesting.verify();
    });

    it('should zero eating-out entries and skip null macros in day totals', () => {
      const { store, httpTesting } = setup();
      const eatingOut = createMockMealPlanEntry({
        id: '55555555-5555-4555-8555-555555555555',
        slot: 'snack_other',
        eatingOut: true,
        computedMacros: { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
      });

      store.loadWeek('2026-12-14');
      expectWeekGet(httpTesting).flush([oatmeal, deleted, eatingOut]);

      expect(store.dayMacros('2026-12-14', {})).toEqual({ kcal: 390, proteinG: 22, carbsG: 26, fatG: 21 });
      httpTesting.verify();
    });

    it('should expose a load error key when the week request fails', () => {
      const { store, httpTesting } = setup();

      store.loadWeek('2026-12-14');
      expectWeekGet(httpTesting).flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

      expect(store.isLoading()).toBe(false);
      expect(store.error()).toBe('ERRORS.MEAL_PLAN_LOAD_FAILED');
      httpTesting.verify();
    });
  });

  describe('addRecipeMeal', () => {
    it('should POST with dual-portion defaults and append the created entry', () => {
      const { store, httpTesting } = setup();
      const recipe = createMockRecipe({ baseServings: 3, title: 'Shakshuka with Feta' });
      const onSuccess = vi.fn();

      store.addRecipeMeal({ planDate: '2026-12-14', slot: 'lunch_dinner', recipe, onSuccess });

      const req = httpTesting.expectOne('/api/meal-plans');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        planDate: '2026-12-14',
        slot: 'lunch_dinner',
        recipeId: recipe.id,
        cookPortions: 3,
        eatPortions: 1,
        eatUnit: 'portion',
        eatingOut: false,
        saveQuickAsProduct: false,
      });

      const created = createMockMealPlanEntry({ id: '66666666-6666-4666-8666-666666666666', slot: 'lunch_dinner' });
      req.flush(created);

      expect(store.dayEntries('2026-12-14')).toContain(created);
      expect(onSuccess).toHaveBeenCalledWith(created);
      httpTesting.verify();
    });

    it('should clamp fractional base servings to a 0.5 cookPortions step', () => {
      const { store, httpTesting } = setup();
      const recipe = createMockRecipe({ baseServings: 2.2 });

      store.addRecipeMeal({ planDate: '2026-12-14', slot: 'breakfast', recipe });

      const req = httpTesting.expectOne('/api/meal-plans');
      expect(req.request.body.cookPortions).toBe(2);
      req.flush(createMockMealPlanEntry());
      httpTesting.verify();
    });

    it('should toast an error and keep state untouched when creation fails', () => {
      const { store, httpTesting } = setup();
      const recipe = createMockRecipe();

      store.loadWeek('2026-12-14');
      expectWeekGet(httpTesting).flush([oatmeal]);

      store.addRecipeMeal({ planDate: '2026-12-14', slot: 'breakfast', recipe });
      httpTesting
        .expectOne(req => req.method === 'POST')
        .flush({ message: 'nope' }, { status: 400, statusText: 'Bad Request' });

      expect(store.dayEntries('2026-12-14')).toEqual([oatmeal]);
      httpTesting.verify();
    });
  });

  describe('silent shopping refresh', () => {
    const quickMacros = { kcal: 320, proteinG: 18, carbsG: 40, fatG: 12 };
    const swapRecipeId = '99999999-9999-4999-8999-999999999999';

    interface RefreshContext {
      store: InstanceType<typeof MealPlanStore>;
      httpTesting: HttpTestingController;
    }

    interface RefreshCase {
      name: string;
      invoke: (context: RefreshContext) => void;
    }

    function loadWeek(httpTesting: HttpTestingController, entries: ReturnType<typeof createMockMealPlanEntry>[]): void {
      const store = TestBed.inject(MealPlanStore);
      store.loadWeek('2026-12-14');
      httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans').flush(entries);
    }

    const refreshCases: RefreshCase[] = [
      {
        name: 'addRecipeMeal',
        invoke: ({ store, httpTesting }) => {
          store.addRecipeMeal({ planDate: '2026-12-14', slot: 'breakfast', recipe: createMockRecipe() });
          httpTesting.expectOne('/api/meal-plans').flush(createMockMealPlanEntry());
        },
      },
      {
        name: 'addCompoundMeal',
        invoke: ({ store, httpTesting }) => {
          const compound = createMockCompoundEntry();
          store.addCompoundMeal({
            planDate: '2026-12-14',
            slot: 'lunch_dinner',
            components: compound.components ?? [],
          });
          httpTesting.expectOne('/api/meal-plans').flush(compound);
        },
      },
      {
        name: 'addQuickMeal',
        invoke: ({ store, httpTesting }) => {
          store.addQuickMeal({ planDate: '2026-12-14', slot: 'snack_other', quickMacros });
          httpTesting.expectOne('/api/meal-plans').flush(createMockMealPlanEntry({ entryKind: 'quick' }));
        },
      },
      {
        name: 'updateCompoundMeal',
        invoke: ({ store, httpTesting }) => {
          const compound = createMockCompoundEntry({ id: '11111111-1111-4111-8111-111111111111' });
          loadWeek(httpTesting, [compound]);
          store.updateCompoundMeal({ id: compound.id, components: compound.components ?? [] });
          httpTesting.expectOne(`/api/meal-plans/${compound.id}`).flush(compound);
        },
      },
      {
        name: 'updateQuickMacros',
        invoke: ({ store, httpTesting }) => {
          const quick = createMockMealPlanEntry({
            id: '11111111-1111-4111-8111-111111111111',
            entryKind: 'quick',
            quickMacros: null,
          });
          loadWeek(httpTesting, [quick]);
          store.updateQuickMacros(quick.id, quickMacros);
          httpTesting
            .expectOne(`/api/meal-plans/${quick.id}`)
            .flush(createMockMealPlanEntry({ id: quick.id, entryKind: 'quick', quickMacros }));
        },
      },
      {
        name: 'removeEntry',
        invoke: ({ store, httpTesting }) => {
          loadWeek(httpTesting, [oatmeal]);
          store.removeEntry(oatmeal.id);
          httpTesting.expectOne(`/api/meal-plans/${oatmeal.id}`).flush(null, { status: 204, statusText: 'No Content' });
        },
      },
      {
        name: 'repeatDay',
        invoke: ({ store, httpTesting }) => {
          store.repeatDay({ sourceDate: '2026-12-14', targetDate: '2026-12-15', mode: 'replace' });
          httpTesting.expectOne('/api/meal-plans/repeat-day').flush([]);
        },
      },
      {
        name: 'applySuggestedDay',
        invoke: ({ store, httpTesting }) => {
          store.applySuggestedDay({
            planDate: '2026-12-14',
            mode: 'replace',
            picks: [{ slot: 'breakfast', recipeId: '44444444-4444-4444-8444-444444444444' }],
          });
          httpTesting.expectOne('/api/meal-plans/suggestions/day/apply').flush([]);
        },
      },
      {
        name: 'swapEntry',
        invoke: ({ store, httpTesting }) => {
          loadWeek(httpTesting, [oatmeal]);
          store.swapEntry({ id: oatmeal.id, recipeId: swapRecipeId, title: 'Shakshuka with Feta' });
          httpTesting
            .expectOne(`/api/meal-plans/${oatmeal.id}`)
            .flush(createMockMealPlanEntry({ id: oatmeal.id, recipeId: swapRecipeId }));
        },
      },
      {
        name: 'resetEatToPortion',
        invoke: ({ store, httpTesting }) => {
          const gramEntry = createMockMealPlanEntry({
            id: '11111111-1111-4111-8111-111111111111',
            eatPortions: 150,
            eatUnit: 'g',
          });
          loadWeek(httpTesting, [gramEntry]);
          store.resetEatToPortion(gramEntry.id);
          httpTesting
            .expectOne(`/api/meal-plans/${gramEntry.id}`)
            .flush(createMockMealPlanEntry({ id: gramEntry.id, eatPortions: 1 }));
        },
      },
    ];

    it.each(refreshCases)('should trigger a silent shopping-list refresh after a successful $name', ({ invoke }) => {
      const { store, httpTesting } = setup();
      const refreshSpy = vi.spyOn(TestBed.inject(ShoppingListStore), 'refreshSilently');

      invoke({ store, httpTesting });

      expect(refreshSpy).toHaveBeenCalledTimes(1);
      httpTesting.verify();
    });
  });

  describe('removeEntry', () => {
    it('should DELETE optimistically and roll back with an error toast on failure', () => {
      const { store, httpTesting } = setup();

      store.loadWeek('2026-12-14');
      expectWeekGet(httpTesting).flush([oatmeal, shakshuka]);

      store.removeEntry(oatmeal.id);
      expect(store.dayEntries('2026-12-14')).toEqual([]);

      const req = httpTesting.expectOne(`/api/meal-plans/${oatmeal.id}`);
      expect(req.request.method).toBe('DELETE');
      req.flush({ message: 'gone wrong' }, { status: 500, statusText: 'Server Error' });

      expect(store.dayEntries('2026-12-14')).toEqual([oatmeal]);
      httpTesting.verify();
    });

    it('should keep the entry removed after a successful DELETE', () => {
      const { store, httpTesting } = setup();

      store.loadWeek('2026-12-14');
      expectWeekGet(httpTesting).flush([oatmeal, shakshuka]);

      store.removeEntry(oatmeal.id);
      httpTesting.expectOne(`/api/meal-plans/${oatmeal.id}`).flush(null, { status: 204, statusText: 'No Content' });

      expect(store.dayEntries('2026-12-14')).toEqual([]);
      httpTesting.verify();
    });
  });

  describe('repeatDay', () => {
    it('should replace the target day with the response entries', () => {
      const { store, httpTesting } = setup();
      const existingTarget = createMockMealPlanEntry({
        id: '77777777-7777-4777-8777-777777777777',
        planDate: '2026-12-15',
        slot: 'breakfast',
      });
      const repeated = createMockMealPlanEntry({
        id: '88888888-8888-4888-8888-888888888888',
        planDate: '2026-12-15',
        slot: 'breakfast',
      });

      store.loadWeek('2026-12-14');
      expectWeekGet(httpTesting).flush([oatmeal, existingTarget]);

      const onSuccess = vi.fn();
      store.repeatDay({ sourceDate: '2026-12-14', targetDate: '2026-12-15', mode: 'replace', onSuccess });

      const req = httpTesting.expectOne('/api/meal-plans/repeat-day');
      expect(req.request.body).toEqual({ sourceDate: '2026-12-14', targetDate: '2026-12-15', mode: 'replace' });
      req.flush([repeated]);

      expect(store.dayEntries('2026-12-15')).toEqual([repeated]);
      expect(onSuccess).toHaveBeenCalled();
      httpTesting.verify();
    });

    it('should toast an error when repeat-day fails', () => {
      const { store, httpTesting } = setup();

      store.repeatDay({ sourceDate: '2026-12-14', targetDate: '2026-12-14', mode: 'append' });
      httpTesting
        .expectOne('/api/meal-plans/repeat-day')
        .flush({ message: 'same day' }, { status: 400, statusText: 'Bad Request' });

      httpTesting.verify();
    });
  });
});
