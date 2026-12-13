import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { MealSlot, RecipeListQuery, RecipeResponse } from '@kajet/shared-contracts';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { concatMap, pipe, switchMap, tap } from 'rxjs';

import { signalStoreDevtools } from '@/core/devtools';

import { RecipesApiService } from '../services/recipes-api.service';

interface RecipesState {
  recipes: readonly RecipeResponse[];
  knownTags: readonly string[];
  selectedRecipe: RecipeResponse | null;
  search: string;
  slot: MealSlot | null;
  tag: string | null;
  isLoadingList: boolean;
  isLoadingDetail: boolean;
  isDeleting: boolean;
  error: string | null;
}

const initialState: RecipesState = {
  recipes: [],
  knownTags: [],
  selectedRecipe: null,
  search: '',
  slot: null,
  tag: null,
  isLoadingList: false,
  isLoadingDetail: false,
  isDeleting: false,
  error: null,
};

const RECIPE_ERROR_KEYS = {
  notFound: marker('ERRORS.RECIPE_NOT_FOUND'),
  unavailable: marker('ERRORS.SERVICE_UNAVAILABLE'),
  loadFailed: marker('ERRORS.RECIPE_LOAD_FAILED'),
  deleteFailed: marker('ERRORS.RECIPE_DELETE_FAILED'),
} as const;

function extractRecipeErrorKey(err: unknown, fallbackKey: string): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 404) return RECIPE_ERROR_KEYS.notFound;
    if (err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504) {
      return RECIPE_ERROR_KEYS.unavailable;
    }
  }
  return fallbackKey;
}

function collectUniqueTags(recipes: readonly RecipeResponse[], existing: readonly string[] = []): string[] {
  const seen = new Set<string>(existing);
  for (const recipe of recipes) {
    for (const tag of recipe.tags) {
      seen.add(tag);
    }
  }
  return Array.from(seen);
}

export const RecipesStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ knownTags, recipes, search, slot, tag }) => ({
    allTags: computed(() => knownTags()),
    recipeCount: computed(() => recipes().length),
    hasActiveFilters: computed(() => Boolean(search().trim() || slot() !== null || tag() !== null)),
  })),
  withMethods((store, recipesApi = inject(RecipesApiService)) => {
    const buildQuery = (): RecipeListQuery => ({
      ...(store.search().trim() ? { search: store.search().trim() } : {}),
      ...(store.slot() ? { slot: store.slot() ?? undefined } : {}),
      ...(store.tag() ? { tag: store.tag() ?? undefined } : {}),
    });

    const loadList = rxMethod<RecipeListQuery>(
      pipe(
        tap(() => patchState(store, { isLoadingList: true, error: null })),
        switchMap(query =>
          recipesApi.list(query).pipe(
            tapResponse({
              next: recipes => {
                const isUnfiltered = !query.search && !query.slot && !query.tag;
                const knownTags = isUnfiltered
                  ? collectUniqueTags(recipes)
                  : collectUniqueTags(recipes, store.knownTags());
                patchState(store, {
                  recipes,
                  knownTags,
                  isLoadingList: false,
                  error: null,
                });
              },
              error: err => {
                patchState(store, {
                  isLoadingList: false,
                  error: extractRecipeErrorKey(err, RECIPE_ERROR_KEYS.loadFailed),
                });
              },
            })
          )
        )
      )
    );

    const loadDetail = rxMethod<string>(
      pipe(
        tap(id =>
          patchState(store, {
            isLoadingDetail: true,
            error: null,
            selectedRecipe: store.selectedRecipe()?.id === id ? store.selectedRecipe() : null,
          })
        ),
        switchMap(id =>
          recipesApi.getById(id).pipe(
            tapResponse({
              next: recipe => {
                patchState(store, {
                  selectedRecipe: recipe,
                  knownTags: collectUniqueTags([recipe], store.knownTags()),
                  isLoadingDetail: false,
                  error: null,
                });
              },
              error: err => {
                patchState(store, {
                  selectedRecipe: null,
                  isLoadingDetail: false,
                  error: extractRecipeErrorKey(err, RECIPE_ERROR_KEYS.loadFailed),
                });
              },
            })
          )
        )
      )
    );

    const deleteById = rxMethod<{ id: string; onSuccess?: () => void; onError?: (err: unknown) => void }>(
      pipe(
        tap(() => patchState(store, { isDeleting: true, error: null })),
        concatMap(({ id, onSuccess, onError }) =>
          recipesApi.delete(id).pipe(
            tapResponse({
              next: () => {
                const nextRecipes = store.recipes().filter(recipe => recipe.id !== id);
                const selected = store.selectedRecipe()?.id === id ? null : store.selectedRecipe();
                patchState(store, {
                  recipes: nextRecipes,
                  selectedRecipe: selected,
                  isDeleting: false,
                  error: null,
                });
                onSuccess?.();
              },
              error: err => {
                patchState(store, {
                  isDeleting: false,
                  error: extractRecipeErrorKey(err, RECIPE_ERROR_KEYS.deleteFailed),
                });
                onError?.(err);
              },
            })
          )
        )
      )
    );

    return {
      loadRecipes(): void {
        loadList(buildQuery());
      },

      setSearch(search: string): void {
        if (store.search() === search) return;
        patchState(store, { search });
        loadList(buildQuery());
      },

      setSlotFilter(slot: MealSlot | null): void {
        if (store.slot() === slot) return;
        patchState(store, { slot });
        loadList(buildQuery());
      },

      setTagFilter(tag: string | null): void {
        if (store.tag() === tag) return;
        patchState(store, { tag });
        loadList(buildQuery());
      },

      clearFilters(): void {
        patchState(store, { search: '', slot: null, tag: null });
        loadList({});
      },

      loadRecipeById(id: string): void {
        loadDetail(id);
      },

      clearSelectedRecipe(): void {
        patchState(store, { selectedRecipe: null, error: null });
      },

      deleteRecipe(params: { id: string; onSuccess?: () => void; onError?: (err: unknown) => void }): void {
        deleteById(params);
      },
    };
  }),
  withHooks({
    onInit(store) {
      signalStoreDevtools('RecipesStore', store);
    },
  })
);
