import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';
import { ShoppingListStore } from '@/features/shopping-list';

import { createMockCompoundEntry, createMockMealPlanEntry } from '../testing/mock-meal-plan-entry';
import { MealPlanStore } from './meal-plan.store';

describe('MealPlanStore silent shopping refresh', () => {
  const oatmeal = createMockMealPlanEntry({ id: '11111111-1111-4111-8111-111111111111' });
  const quickMacros = { kcal: 320, proteinG: 18, carbsG: 40, fatG: 12 };
  const swapRecipeId = '99999999-9999-4999-8999-999999999999';

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    return {
      store: TestBed.inject(MealPlanStore),
      httpTesting: TestBed.inject(HttpTestingController),
    };
  }

  function loadWeek(httpTesting: HttpTestingController, entries: ReturnType<typeof createMockMealPlanEntry>[]): void {
    const store = TestBed.inject(MealPlanStore);
    store.loadWeek('2026-12-14');
    httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans').flush(entries);
  }

  const refreshCases = [
    {
      name: 'addRecipeMeal',
      invoke: (store: InstanceType<typeof MealPlanStore>, httpTesting: HttpTestingController) => {
        store.addRecipeMeal({ planDate: '2026-12-14', slot: 'breakfast', recipe: createMockRecipe() });
        httpTesting.expectOne('/api/meal-plans').flush(createMockMealPlanEntry());
      },
    },
    {
      name: 'addCompoundMeal',
      invoke: (store: InstanceType<typeof MealPlanStore>, httpTesting: HttpTestingController) => {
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
      invoke: (store: InstanceType<typeof MealPlanStore>, httpTesting: HttpTestingController) => {
        store.addQuickMeal({ planDate: '2026-12-14', slot: 'snack_other', quickMacros });
        httpTesting.expectOne('/api/meal-plans').flush(createMockMealPlanEntry({ entryKind: 'quick' }));
      },
    },
    {
      name: 'updateCompoundMeal',
      invoke: (store: InstanceType<typeof MealPlanStore>, httpTesting: HttpTestingController) => {
        const compound = createMockCompoundEntry({ id: oatmeal.id });
        loadWeek(httpTesting, [compound]);
        store.updateCompoundMeal({ id: compound.id, components: compound.components ?? [] });
        httpTesting.expectOne(`/api/meal-plans/${compound.id}`).flush(compound);
      },
    },
    {
      name: 'updateQuickMacros',
      invoke: (store: InstanceType<typeof MealPlanStore>, httpTesting: HttpTestingController) => {
        const quick = createMockMealPlanEntry({ id: oatmeal.id, entryKind: 'quick', quickMacros: null });
        loadWeek(httpTesting, [quick]);
        store.updateQuickMacros(quick.id, quickMacros);
        httpTesting
          .expectOne(`/api/meal-plans/${quick.id}`)
          .flush(createMockMealPlanEntry({ id: quick.id, entryKind: 'quick', quickMacros }));
      },
    },
    {
      name: 'removeEntry',
      invoke: (store: InstanceType<typeof MealPlanStore>, httpTesting: HttpTestingController) => {
        loadWeek(httpTesting, [oatmeal]);
        store.removeEntry(oatmeal.id);
        httpTesting.expectOne(`/api/meal-plans/${oatmeal.id}`).flush(null, { status: 204, statusText: 'No Content' });
      },
    },
    {
      name: 'repeatDay',
      invoke: (store: InstanceType<typeof MealPlanStore>, httpTesting: HttpTestingController) => {
        store.repeatDay({ sourceDate: '2026-12-14', targetDate: '2026-12-15', mode: 'replace' });
        httpTesting.expectOne('/api/meal-plans/repeat-day').flush([]);
      },
    },
    {
      name: 'applySuggestedDay',
      invoke: (store: InstanceType<typeof MealPlanStore>, httpTesting: HttpTestingController) => {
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
      invoke: (store: InstanceType<typeof MealPlanStore>, httpTesting: HttpTestingController) => {
        loadWeek(httpTesting, [oatmeal]);
        store.swapEntry({ id: oatmeal.id, recipeId: swapRecipeId, title: 'Shakshuka with Feta' });
        httpTesting
          .expectOne(`/api/meal-plans/${oatmeal.id}`)
          .flush(createMockMealPlanEntry({ id: oatmeal.id, recipeId: swapRecipeId }));
      },
    },
    {
      name: 'resetEatToPortion',
      invoke: (store: InstanceType<typeof MealPlanStore>, httpTesting: HttpTestingController) => {
        const gramEntry = createMockMealPlanEntry({ id: oatmeal.id, eatPortions: 150, eatUnit: 'g' });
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

    invoke(store, httpTesting);

    expect(refreshSpy).toHaveBeenCalledTimes(1);
    httpTesting.verify();
  });

  it.each([
    {
      name: 'stepCookPortions',
      trigger: (store: InstanceType<typeof MealPlanStore>) => store.stepCookPortions(oatmeal.id, 1),
      entry: oatmeal,
    },
    {
      name: 'stepEatPortions',
      trigger: (store: InstanceType<typeof MealPlanStore>) => store.stepEatPortions(oatmeal.id, 1),
      entry: oatmeal,
    },
    {
      name: 'setEatUnit',
      trigger: (store: InstanceType<typeof MealPlanStore>) => store.setEatUnit(oatmeal.id, 'g', 120),
      entry: oatmeal,
    },
    {
      name: 'toggleEatingOut',
      trigger: (store: InstanceType<typeof MealPlanStore>) => store.toggleEatingOut(oatmeal.id, true),
      entry: oatmeal,
    },
    {
      name: 'stepComponentGrams',
      trigger: (store: InstanceType<typeof MealPlanStore>, entry: ReturnType<typeof createMockMealPlanEntry>) => {
        const componentId = entry.components?.[0]?.id ?? '';
        store.stepComponentGrams(entry.id, componentId, 1);
      },
      entry: createMockCompoundEntry({ id: oatmeal.id }),
    },
  ])('should trigger a silent shopping-list refresh after debounced $name settles', ({ trigger, entry }) => {
    vi.useFakeTimers();
    try {
      const { store, httpTesting } = setup();
      const refreshSpy = vi.spyOn(TestBed.inject(ShoppingListStore), 'refreshSilently');
      loadWeek(httpTesting, [entry]);

      trigger(store, entry);
      expect(refreshSpy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(300);
      httpTesting.expectOne(req => req.method === 'PATCH' && req.url === `/api/meal-plans/${entry.id}`).flush(entry);

      expect(refreshSpy).toHaveBeenCalledTimes(1);
      httpTesting.verify();
    } finally {
      vi.useRealTimers();
    }
  });

  it('should not refresh the shopping list when a debounced PATCH fails', () => {
    vi.useFakeTimers();
    try {
      const { store, httpTesting } = setup();
      const refreshSpy = vi.spyOn(TestBed.inject(ShoppingListStore), 'refreshSilently');
      loadWeek(httpTesting, [oatmeal]);

      store.stepCookPortions(oatmeal.id, 1);
      vi.advanceTimersByTime(300);
      httpTesting
        .expectOne(req => req.method === 'PATCH' && req.url === `/api/meal-plans/${oatmeal.id}`)
        .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

      expect(refreshSpy).not.toHaveBeenCalled();
      httpTesting.verify();
    } finally {
      vi.useRealTimers();
    }
  });
});
