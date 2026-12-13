import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { createMockOriginalRecipe, createMockRecipe } from '../testing/mock-recipe';
import { RecipesStore } from './recipes.store';

describe('RecipesStore', () => {
  const shakshuka = createMockRecipe();
  const applePie = createMockOriginalRecipe();

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()],
    });

    const store = TestBed.inject(RecipesStore);
    const httpTesting = TestBed.inject(HttpTestingController);

    return { store, httpTesting };
  }

  it('should load recipes from GET /api/recipes and populate known tags', () => {
    const { store, httpTesting } = setup();

    store.loadRecipes();

    const req = httpTesting.expectOne('/api/recipes');
    expect(req.request.method).toBe('GET');
    req.flush([shakshuka, applePie]);

    expect(store.recipes()).toEqual([shakshuka, applePie]);
    expect(store.isLoadingList()).toBe(false);
    expect(store.allTags()).toEqual(['#vegetarian', '#quick', '#family', '#dessert']);
    httpTesting.verify();
  });

  it('should pass search, slot, and tag query parameters to GET /api/recipes while preserving known tags', () => {
    const { store, httpTesting } = setup();

    store.loadRecipes();
    httpTesting.expectOne('/api/recipes').flush([shakshuka, applePie]);

    store.setSlotFilter('breakfast');
    const slotReq = httpTesting.expectOne(req => req.url === '/api/recipes' && req.params.get('slot') === 'breakfast');
    expect(slotReq.request.params.has('search')).toBe(false);
    expect(slotReq.request.params.has('tag')).toBe(false);
    slotReq.flush([shakshuka]);

    store.setSearch('feta');
    const searchReq = httpTesting.expectOne(
      req => req.url === '/api/recipes' && req.params.get('slot') === 'breakfast' && req.params.get('search') === 'feta'
    );
    searchReq.flush([shakshuka]);

    store.setTagFilter('#quick');
    const tagReq = httpTesting.expectOne(
      req =>
        req.url === '/api/recipes' &&
        req.params.get('slot') === 'breakfast' &&
        req.params.get('search') === 'feta' &&
        req.params.get('tag') === '#quick'
    );
    tagReq.flush([shakshuka]);

    expect(store.allTags()).toEqual(['#vegetarian', '#quick', '#family', '#dessert']);

    store.clearFilters();
    const resetReq = httpTesting.expectOne(req => req.url === '/api/recipes' && req.params.keys().length === 0);
    resetReq.flush([shakshuka, applePie]);

    expect(store.hasActiveFilters()).toBe(false);
    httpTesting.verify();
  });

  it('should load a single recipe detail by id and expose not-found error on 404', () => {
    const { store, httpTesting } = setup();

    store.loadRecipeById(shakshuka.id);

    const okReq = httpTesting.expectOne(`/api/recipes/${shakshuka.id}`);
    expect(okReq.request.method).toBe('GET');
    okReq.flush(shakshuka);

    expect(store.selectedRecipe()).toEqual(shakshuka);
    expect(store.isLoadingDetail()).toBe(false);
    expect(store.error()).toBeNull();

    store.loadRecipeById('99999999-9999-4999-8999-999999999999');
    const missReq = httpTesting.expectOne('/api/recipes/99999999-9999-4999-8999-999999999999');
    missReq.flush({ message: 'Recipe not found' }, { status: 404, statusText: 'Not Found' });

    expect(store.selectedRecipe()).toBeNull();
    expect(store.error()).toBe('ERRORS.RECIPE_NOT_FOUND');
    httpTesting.verify();
  });

  it('should clear stale selectedRecipe when loading a different recipe id', () => {
    const { store, httpTesting } = setup();

    store.loadRecipeById(shakshuka.id);
    httpTesting.expectOne(`/api/recipes/${shakshuka.id}`).flush(shakshuka);
    expect(store.selectedRecipe()).toEqual(shakshuka);

    store.loadRecipeById(applePie.id);
    expect(store.selectedRecipe()).toBeNull();
    expect(store.isLoadingDetail()).toBe(true);

    httpTesting.expectOne(`/api/recipes/${applePie.id}`).flush(applePie);
    expect(store.selectedRecipe()).toEqual(applePie);
    httpTesting.verify();
  });

  it('should delete an owned recipe via DELETE /api/recipes/:id and update store state', () => {
    const { store, httpTesting } = setup();
    const onSuccess = vi.fn();

    store.loadRecipes();
    httpTesting.expectOne('/api/recipes').flush([shakshuka, applePie]);

    store.loadRecipeById(shakshuka.id);
    httpTesting.expectOne(`/api/recipes/${shakshuka.id}`).flush(shakshuka);

    store.deleteRecipe({ id: shakshuka.id, onSuccess });

    const delReq = httpTesting.expectOne(`/api/recipes/${shakshuka.id}`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null, { status: 204, statusText: 'No Content' });

    expect(store.recipes()).toEqual([applePie]);
    expect(store.selectedRecipe()).toBeNull();
    expect(store.isDeleting()).toBe(false);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    httpTesting.verify();
  });
});
