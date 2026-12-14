import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type {
  CreateRecipeInput,
  MealSlot,
  RecipeErrorCode,
  RecipeListQuery,
  RecipeResponse,
  UpdateRecipeInput,
} from '@kajet/shared-contracts';
import { RECIPE_ERROR_CODES } from '@kajet/shared-contracts';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { concatMap, pipe, switchMap, tap } from 'rxjs';

import { signalStoreDevtools } from '@/core/devtools';

import { RecipesApiService } from '../services/recipes-api.service';

interface RecipesState {
  recipes: readonly RecipeResponse[];
  knownTags: readonly string[];
  hasLoadedAllTags: boolean;
  selectedRecipe: RecipeResponse | null;
  search: string;
  slot: MealSlot | null;
  tag: string | null;
  isLoadingList: boolean;
  isLoadingDetail: boolean;
  isSaving: boolean;
  isDeleting: boolean;
  error: string | null;
}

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

const RECIPE_ERROR_KEYS = {
  notFound: marker('ERRORS.RECIPE_NOT_FOUND'),
  unavailable: marker('ERRORS.SERVICE_UNAVAILABLE'),
  loadFailed: marker('ERRORS.RECIPE_LOAD_FAILED'),
  saveFailed: marker('ERRORS.RECIPE_SAVE_FAILED'),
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

const SAVE_ERROR_CODE_KEYS: Record<RecipeErrorCode, string> = {
  [RECIPE_ERROR_CODES.IMPORTED_RECIPE_PRIVATE]: marker('ERRORS.IMPORTED_RECIPE_PRIVATE'),
  [RECIPE_ERROR_CODES.STEP_INGREDIENT_MISSING]: marker('ERRORS.STEP_INGREDIENT_MISSING'),
  [RECIPE_ERROR_CODES.TOTAL_TIME_BELOW_ACTIVE]: marker('ERRORS.TOTAL_TIME_BELOW_ACTIVE'),
};

const RECIPE_ERROR_CODE_VALUES: readonly string[] = Object.values(RECIPE_ERROR_CODES);

function isRecipeErrorCode(code: string): code is RecipeErrorCode {
  return RECIPE_ERROR_CODE_VALUES.includes(code);
}

/** Maps a save rejection to an i18n key; raw server text is never surfaced to the user. */
function extractSaveErrorKey(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 400 || err.status === 403) {
      const body: unknown = err.error;
      if (
        body &&
        typeof body === 'object' &&
        'code' in body &&
        typeof body.code === 'string' &&
        isRecipeErrorCode(body.code)
      ) {
        return SAVE_ERROR_CODE_KEYS[body.code];
      }
    }
    return extractRecipeErrorKey(err, RECIPE_ERROR_KEYS.saveFailed);
  }
  return RECIPE_ERROR_KEYS.saveFailed;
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

function upsertRecipe(recipes: readonly RecipeResponse[], saved: RecipeResponse): RecipeResponse[] {
  const index = recipes.findIndex(item => item.id === saved.id);
  if (index === -1) return [saved, ...recipes];
  return recipes.map((item, idx) => (idx === index ? saved : item));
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
                  hasLoadedAllTags: isUnfiltered ? true : store.hasLoadedAllTags(),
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

    const loadKnownTags = rxMethod<void>(
      pipe(
        switchMap(() =>
          recipesApi.list({}).pipe(
            tapResponse({
              next: recipes => {
                patchState(store, {
                  knownTags: collectUniqueTags(recipes),
                  hasLoadedAllTags: true,
                });
              },
              error: () => {
                // Non-fatal: filtered list stays visible even if tag preload fails.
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

    type SaveRequest = (
      | { readonly mode: 'create'; readonly input: CreateRecipeInput }
      | { readonly mode: 'update'; readonly id: string; readonly input: UpdateRecipeInput }
    ) & {
      readonly onSuccess?: (recipe: RecipeResponse) => void;
      readonly onError?: (errorKey: string) => void;
    };

    const saveOne = rxMethod<SaveRequest>(
      pipe(
        tap(() => patchState(store, { isSaving: true, error: null })),
        concatMap(request => {
          const call$ =
            request.mode === 'create' ? recipesApi.create(request.input) : recipesApi.update(request.id, request.input);
          return call$.pipe(
            tapResponse({
              next: recipe => {
                patchState(store, {
                  recipes: upsertRecipe(store.recipes(), recipe),
                  selectedRecipe: recipe,
                  knownTags: collectUniqueTags([recipe], store.knownTags()),
                  isSaving: false,
                  error: null,
                });
                request.onSuccess?.(recipe);
              },
              error: err => {
                patchState(store, { isSaving: false });
                request.onError?.(extractSaveErrorKey(err));
              },
            })
          );
        })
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
                const isUnfiltered = !store.hasActiveFilters();
                patchState(store, {
                  recipes: nextRecipes,
                  ...(isUnfiltered
                    ? { knownTags: collectUniqueTags(nextRecipes), hasLoadedAllTags: true }
                    : { hasLoadedAllTags: false }),
                  selectedRecipe: selected,
                  isDeleting: false,
                  error: null,
                });
                if (!isUnfiltered) {
                  loadKnownTags();
                }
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
      loadRecipes(options?: { ensureAllTags?: boolean }): void {
        const query = buildQuery();
        loadList(query);
        if (options?.ensureAllTags && store.hasActiveFilters() && !store.hasLoadedAllTags()) {
          loadKnownTags();
        }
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

      createRecipe(params: {
        input: CreateRecipeInput;
        onSuccess?: (recipe: RecipeResponse) => void;
        onError?: (errorKey: string) => void;
      }): void {
        saveOne({ mode: 'create', ...params });
      },

      updateRecipe(params: {
        id: string;
        input: UpdateRecipeInput;
        onSuccess?: (recipe: RecipeResponse) => void;
        onError?: (errorKey: string) => void;
      }): void {
        saveOne({ mode: 'update', ...params });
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
