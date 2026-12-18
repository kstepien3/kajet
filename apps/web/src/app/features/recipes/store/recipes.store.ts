import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';

import { signalStoreDevtools } from '@/core/devtools';

import { RecipesApiService } from '../services/recipes-api.service';
import { createRecipesMethods } from './recipes.store.methods';
import type { RecipesMethodSources, RecipesState } from './recipes.store.types';

const initialState: RecipesState = {
  recipes: [],
  knownTags: [],
  hasLoadedAllTags: false,
  selectedRecipe: null,
  search: '',
  slot: null,
  tag: null,
  isLoadingList: false,
  isLoadingDetail: false,
  isSaving: false,
  isDeleting: false,
  error: null,
};

export const RecipesStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ knownTags, recipes, search, slot, tag }) => ({
    allTags: computed(() => knownTags()),
    recipeCount: computed(() => recipes().length),
    hasActiveFilters: computed(() => Boolean(search().trim() || slot() !== null || tag() !== null)),
  })),
  withMethods((store, recipesApi = inject(RecipesApiService)) => {
    const sources: RecipesMethodSources = {
      patch: partial => patchState(store, partial),
      recipes: store.recipes,
      knownTags: store.knownTags,
      hasLoadedAllTags: store.hasLoadedAllTags,
      selectedRecipe: store.selectedRecipe,
      search: store.search,
      slot: store.slot,
      tag: store.tag,
      hasActiveFilters: store.hasActiveFilters,
    };

    return {
      ...createRecipesMethods({ sources, recipesApi }),
    };
  }),
  withHooks({
    onInit(store) {
      signalStoreDevtools('RecipesStore', store);
    },
  })
);
