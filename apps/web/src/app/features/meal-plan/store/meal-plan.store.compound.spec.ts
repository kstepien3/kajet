import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { calculateCompoundMealMacros } from '@kajet/nutrition-engine';
import type { MealPlanEntryResponse } from '@kajet/shared-contracts';
import { ZenToastService } from '@ui/toast';
import { vi } from 'vitest';

import { createMockRecipe } from '@/features/recipes/testing/mock-recipe';

import { resolveComponentMacrosPer100g } from '../models/compound-meal.macros';
import { createMockCompoundEntry, createMockMealPlanEntry } from '../testing/mock-meal-plan-entry';
import { MealPlanStore } from './meal-plan.store';

describe('MealPlanStore compound meals', () => {
  const compound = createMockCompoundEntry();
  const recipeEntry = createMockMealPlanEntry();

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const store = TestBed.inject(MealPlanStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const toast = TestBed.inject(ZenToastService);
    const errorSpy = vi.spyOn(toast, 'error');
    const successSpy = vi.spyOn(toast, 'success');

    vi.useFakeTimers();

    return { store, httpTesting, toast, errorSpy, successSpy };
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  function loadCompound(store: InstanceType<typeof MealPlanStore>, entry: MealPlanEntryResponse = compound) {
    store.loadWeek('2026-12-14');
    TestBed.inject(HttpTestingController)
      .expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans')
      .flush([entry]);
  }

  function current(store: InstanceType<typeof MealPlanStore>) {
    return store.dayEntries('2026-12-14')[0];
  }

  describe('addCompoundMeal', () => {
    it('should POST components with customLabel and dual-portion defaults, then append the entry', () => {
      const { store, httpTesting, successSpy } = setup();

      store.addCompoundMeal({
        planDate: '2026-12-14',
        slot: 'lunch_dinner',
        components: compound.components ?? [],
        customLabel: 'Beef goulash with sides',
      });

      const req = httpTesting.expectOne('/api/meal-plans');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        planDate: '2026-12-14',
        slot: 'lunch_dinner',
        components: compound.components,
        customLabel: 'Beef goulash with sides',
        cookPortions: 1,
        eatPortions: 1,
        eatUnit: 'portion',
        eatingOut: false,
        saveQuickAsProduct: false,
      });
      req.flush(compound);

      expect(current(store)).toEqual(compound);
      expect(successSpy).toHaveBeenCalledWith('Added “Beef goulash with sides” to your plan');
      httpTesting.verify();
    });

    it('should omit customLabel when blank and toast the add failure on error', () => {
      const { store, httpTesting, errorSpy } = setup();

      store.addCompoundMeal({
        planDate: '2026-12-14',
        slot: 'snack_other',
        components: compound.components ?? [],
      });

      const req = httpTesting.expectOne('/api/meal-plans');
      expect(req.request.body).not.toHaveProperty('customLabel');
      req.flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

      expect(errorSpy).toHaveBeenCalledWith('Could not add the meal to your plan');
      httpTesting.verify();
    });
  });

  describe('updateCompoundMeal', () => {
    it('should PATCH the full components array optimistically and echo the server entry', () => {
      const { store, httpTesting, successSpy } = setup();
      loadCompound(store);

      const edited = compound.components?.map(component =>
        component.id === 'comp-goulash' ? { ...component, eatGrams: 250 } : component
      );

      store.updateCompoundMeal({ id: compound.id, components: edited ?? [], customLabel: 'Goulash night' });

      expect(current(store).components?.[0]?.eatGrams).toBe(250);
      expect(current(store).customLabel).toBe('Goulash night');

      const req = httpTesting.expectOne(`/api/meal-plans/${compound.id}`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ components: edited, customLabel: 'Goulash night' });

      const saved = { ...compound, components: edited, customLabel: 'Goulash night' };
      req.flush(saved);

      expect(current(store)).toEqual(saved);
      expect(successSpy).toHaveBeenCalledWith('Meal updated');
      httpTesting.verify();
    });

    it('should roll back to the server snapshot and toast on PATCH failure', () => {
      const { store, httpTesting, errorSpy } = setup();
      loadCompound(store);

      const edited = compound.components?.map(component =>
        component.id === 'comp-slaw' ? { ...component, eatGrams: 300 } : component
      );
      store.updateCompoundMeal({ id: compound.id, components: edited ?? [] });

      expect(current(store).components?.[2]?.eatGrams).toBe(300);

      httpTesting
        .expectOne(`/api/meal-plans/${compound.id}`)
        .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

      expect(current(store)).toEqual(compound);
      expect(errorSpy).toHaveBeenCalledWith('Could not save the meal change. Please try again.');
      httpTesting.verify();
    });

    it('should ignore updates for entries that are not compound', () => {
      const { store, httpTesting } = setup();
      store.loadWeek('2026-12-14');
      httpTesting.expectOne(req => req.method === 'GET' && req.url === '/api/meal-plans').flush([recipeEntry]);

      store.updateCompoundMeal({ id: recipeEntry.id, components: compound.components ?? [] });

      vi.advanceTimersByTime(600);
      expect(httpTesting.match(() => true).length).toBe(0);
      httpTesting.verify();
    });
  });

  describe('stepComponentGrams', () => {
    it('should step grams by the component stepGrams and PATCH the full components array', () => {
      const { store, httpTesting } = setup();
      loadCompound(store);

      // comp-goulash: 200 g, step 50.
      store.stepComponentGrams(compound.id, 'comp-goulash', 1);
      store.stepComponentGrams(compound.id, 'comp-goulash', -1);
      expect(current(store).components?.[0]?.eatGrams).toBe(200);

      vi.advanceTimersByTime(300);
      const req = httpTesting.expectOne(`/api/meal-plans/${compound.id}`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ components: compound.components });
      req.flush(compound);
      httpTesting.verify();
    });

    it('should coalesce a burst of gram taps into ONE trailing PATCH with the latest array', () => {
      const { store, httpTesting } = setup();
      loadCompound(store);

      store.stepComponentGrams(compound.id, 'comp-goulash', -1);
      store.stepComponentGrams(compound.id, 'comp-goulash', -1);
      store.stepComponentGrams(compound.id, 'comp-potatoes', 1);

      expect(current(store).components?.[0]?.eatGrams).toBe(100);
      expect(current(store).components?.[1]?.eatGrams).toBe(250);

      vi.advanceTimersByTime(299);
      expect(httpTesting.match(() => true).length).toBe(0);

      vi.advanceTimersByTime(1);
      const req = httpTesting.expectOne(`/api/meal-plans/${compound.id}`);
      const sent = req.request.body as { components: { id: string; eatGrams: number }[] };
      expect(sent.components.find(component => component.id === 'comp-goulash')?.eatGrams).toBe(100);
      expect(sent.components.find(component => component.id === 'comp-potatoes')?.eatGrams).toBe(250);
      req.flush(compound);
      httpTesting.verify();
    });

    it('should clamp decrements at Math.max(stepGrams, eatGrams - stepGrams) so grams stay positive', () => {
      const { store, httpTesting } = setup();
      loadCompound(store);

      // comp-slaw: 150 g, step 25 — taps down to 25 g, then clamps (no further PATCH).
      for (let tap = 0; tap < 10; tap += 1) {
        store.stepComponentGrams(compound.id, 'comp-slaw', -1);
      }
      expect(current(store).components?.[2]?.eatGrams).toBe(25);

      // The server echoes the persisted (clamped) state.
      const stepped = {
        ...compound,
        components: (compound.components ?? []).map(component =>
          component.id === 'comp-slaw' ? { ...component, eatGrams: 25 } : component
        ),
      };
      vi.advanceTimersByTime(300);
      httpTesting.expectOne(`/api/meal-plans/${compound.id}`).flush(stepped);

      store.stepComponentGrams(compound.id, 'comp-slaw', -1);
      expect(current(store).components?.[2]?.eatGrams).toBe(25);

      vi.advanceTimersByTime(600);
      httpTesting.verify();
    });

    it('should roll back optimistically stepped grams and toast on PATCH failure', () => {
      const { store, httpTesting, errorSpy } = setup();
      loadCompound(store);

      store.stepComponentGrams(compound.id, 'comp-goulash', -1);
      expect(current(store).components?.[0]?.eatGrams).toBe(150);

      vi.advanceTimersByTime(300);
      httpTesting
        .expectOne(`/api/meal-plans/${compound.id}`)
        .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

      expect(current(store)).toEqual(compound);
      expect(errorSpy).toHaveBeenCalledWith('Could not save the meal change. Please try again.');
      httpTesting.verify();
    });

    it('should coalesce a gram tap with a cook portions tap into ONE PATCH', () => {
      const { store, httpTesting } = setup();
      loadCompound(store);

      store.stepComponentGrams(compound.id, 'comp-goulash', 1);
      store.stepCookPortions(compound.id, 1);

      expect(current(store)).toMatchObject({ cookPortions: 2.5 });
      expect(current(store).components?.[0]?.eatGrams).toBe(250);

      vi.advanceTimersByTime(300);
      const req = httpTesting.expectOne(`/api/meal-plans/${compound.id}`);
      expect(req.request.body).toMatchObject({ cookPortions: 2.5 });
      const sent = req.request.body as { components: { id: string; eatGrams: number }[] };
      expect(sent.components.find(component => component.id === 'comp-goulash')?.eatGrams).toBe(250);
      req.flush(compound);
      httpTesting.verify();
    });
  });

  describe('dayMacros with compound entries', () => {
    it('should sum compound components through calculateCompoundMealMacros', () => {
      const { store, httpTesting } = setup();
      loadCompound(store);

      expect(store.dayMacros('2026-12-14', {})).toEqual(calculateCompoundMealMacros(compound.components ?? []));
      httpTesting.verify();
    });

    it('should contribute live recipe macros for recipe-linked components without a snapshot', () => {
      const { store, httpTesting } = setup();
      const recipe = createMockRecipe({
        cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
        unitConversions: { gramsPerPortion: 250 },
      });
      const entry = createMockCompoundEntry({
        components: [
          { id: 'comp-oats', label: 'Overnight Oats', eatGrams: 250, stepGrams: 25, recipeId: recipe.id },
          {
            id: 'comp-potatoes',
            label: 'Boiled potatoes',
            eatGrams: 200,
            stepGrams: 50,
            macrosPer100g: { kcal: 77, proteinG: 2, carbsG: 17, fatG: 0.1 },
          },
        ],
      });
      loadCompound(store, entry);

      // Live oats: 240/9.8/37.8/5.5 per 250 g -> 96/3.92/15.12/2.2 per 100 g -> x 250 g
      // = 240/9.8/37.8/5.5; potatoes 200 g = 154/4/34/0.2. Sum: 394/13.8/71.8/5.7.
      expect(store.dayMacros('2026-12-14', { [recipe.id]: recipe })).toEqual({
        kcal: 394,
        proteinG: 13.8,
        carbsG: 71.8,
        fatG: 5.7,
      });
      httpTesting.verify();
    });

    it('should contribute zero for a recipe-linked component without a snapshot when the recipe is unresolvable', () => {
      const { store, httpTesting } = setup();
      const recipe = createMockRecipe({
        cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
        unitConversions: { gramsPerPortion: 250 },
      });
      const entry = createMockCompoundEntry({
        components: [
          { id: 'comp-oats', label: 'Overnight Oats', eatGrams: 250, stepGrams: 25, recipeId: recipe.id },
          {
            id: 'comp-potatoes',
            label: 'Boiled potatoes',
            eatGrams: 200,
            stepGrams: 50,
            macrosPer100g: { kcal: 77, proteinG: 2, carbsG: 17, fatG: 0.1 },
          },
        ],
      });
      loadCompound(store, entry);

      // Empty catalogue passed: the linked component contributes zero, potatoes still count.
      expect(store.dayMacros('2026-12-14', {})).toEqual({ kcal: 154, proteinG: 4, carbsG: 34, fatG: 0.2 });
      httpTesting.verify();
    });

    it('should equal the card per-entry total for a fixture entry mixing live and snapshot macros', () => {
      const { store, httpTesting } = setup();
      const recipe = createMockRecipe({
        cachedPerPortionMacros: { kcal: 240, proteinG: 9.8, carbsG: 37.8, fatG: 5.5 },
        unitConversions: { gramsPerPortion: 250 },
      });
      const entry = createMockCompoundEntry({
        components: [
          { id: 'comp-oats', label: 'Overnight Oats', eatGrams: 250, stepGrams: 25, recipeId: recipe.id },
          ...(compound.components ?? []),
        ],
      });
      loadCompound(store, entry);
      const recipesById = { [recipe.id]: recipe };

      // The card's `totalMacros` formula: every component resolved through the shared
      // policy (live recipe macros first, stored snapshot fallback), then summed.
      const cardTotal = calculateCompoundMealMacros(
        (entry.components ?? []).map(component => ({
          eatGrams: component.eatGrams,
          macrosPer100g: resolveComponentMacrosPer100g(component, recipesById),
        }))
      );

      expect(store.dayMacros('2026-12-14', recipesById)).toEqual(cardTotal);
      httpTesting.verify();
    });

    it('should reflect optimistic gram steps in day totals before the server echo', () => {
      const { store, httpTesting } = setup();
      loadCompound(store);

      store.stepComponentGrams(compound.id, 'comp-goulash', -1);

      const stepped = (compound.components ?? []).map(component =>
        component.id === 'comp-goulash' ? { ...component, eatGrams: 150 } : component
      );
      expect(store.dayMacros('2026-12-14', {})).toEqual(calculateCompoundMealMacros(stepped));

      vi.advanceTimersByTime(300);
      httpTesting.expectOne(`/api/meal-plans/${compound.id}`).flush(compound);
      httpTesting.verify();
    });

    it('should zero eating-out compound entries in day totals', () => {
      const { store, httpTesting } = setup();
      loadCompound(store, { ...compound, eatingOut: true });

      expect(store.dayMacros('2026-12-14', {})).toEqual({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 });
      httpTesting.verify();
    });
  });
});
