import { HttpErrorResponse } from '@angular/common/http';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { tapResponse } from '@ngrx/operators';
import { type RxMethod, rxMethod } from '@ngrx/signals/rxjs-interop';
import { concatMap, pipe, switchMap, tap } from 'rxjs';

import type { MealSlot, RecipeErrorCode, RecipeListQuery, RecipeResponse } from '@kajet/shared-contracts';
import { RECIPE_ERROR_CODES } from '@kajet/shared-contracts';

import type { RecipesApiService } from '../services/recipes-api.service';
import type {
  RecipesCreateParams,
  RecipesDeleteParams,
  RecipesMethods,
  RecipesMethodSources,
  RecipesUpdateParams,
  SaveRequest,
} from './recipes.store.types';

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

/** The list request from the current filter state; empty filters produce an empty query. */
function buildListQuery(sources: Pick<RecipesMethodSources, 'search' | 'slot' | 'tag'>): RecipeListQuery {
  return {
    ...(sources.search().trim() ? { search: sources.search().trim() } : {}),
    ...(sources.slot() ? { slot: sources.slot() ?? undefined } : {}),
    ...(sources.tag() ? { tag: sources.tag() ?? undefined } : {}),
  };
}

/** The filtered-list loader: refreshes `recipes`, folds in tags, and records load errors. */
export function createLoadList(deps: {
  sources: Pick<RecipesMethodSources, 'patch' | 'knownTags' | 'hasLoadedAllTags'>;
  recipesApi: Pick<RecipesApiService, 'list'>;
}): RxMethod<RecipeListQuery> {
  return rxMethod<RecipeListQuery>(
    pipe(
      tap(() => deps.sources.patch({ isLoadingList: true, error: null })),
      switchMap(query =>
        deps.recipesApi.list(query).pipe(
          tapResponse({
            next: recipes => {
              const isUnfiltered = !query.search && !query.slot && !query.tag;
              const knownTags = isUnfiltered
                ? collectUniqueTags(recipes)
                : collectUniqueTags(recipes, deps.sources.knownTags());
              deps.sources.patch({
                recipes,
                knownTags,
                hasLoadedAllTags: isUnfiltered ? true : deps.sources.hasLoadedAllTags(),
                isLoadingList: false,
                error: null,
              });
            },
            error: err => {
              deps.sources.patch({
                isLoadingList: false,
                error: extractRecipeErrorKey(err, RECIPE_ERROR_KEYS.loadFailed),
              });
            },
          })
        )
      )
    )
  );
}

/** The full-tag preload: one unfiltered list call seeds `knownTags` (non-fatal on failure). */
export function createLoadKnownTags(deps: {
  sources: Pick<RecipesMethodSources, 'patch'>;
  recipesApi: Pick<RecipesApiService, 'list'>;
}): RxMethod<void> {
  return rxMethod<void>(
    pipe(
      switchMap(() =>
        deps.recipesApi.list({}).pipe(
          tapResponse({
            next: recipes => {
              deps.sources.patch({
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
}

/** The detail loader: fetches one recipe into `selectedRecipe`, folding its tags in. */
export function createLoadDetail(deps: {
  sources: Pick<RecipesMethodSources, 'patch' | 'selectedRecipe' | 'knownTags'>;
  recipesApi: Pick<RecipesApiService, 'getById'>;
}): RxMethod<string> {
  return rxMethod<string>(
    pipe(
      tap(id =>
        deps.sources.patch({
          isLoadingDetail: true,
          error: null,
          selectedRecipe: deps.sources.selectedRecipe()?.id === id ? deps.sources.selectedRecipe() : null,
        })
      ),
      switchMap(id =>
        deps.recipesApi.getById(id).pipe(
          tapResponse({
            next: recipe => {
              deps.sources.patch({
                selectedRecipe: recipe,
                knownTags: collectUniqueTags([recipe], deps.sources.knownTags()),
                isLoadingDetail: false,
                error: null,
              });
            },
            error: err => {
              deps.sources.patch({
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
}

/** The shared create/update machinery: upserts the saved recipe and reports typed errors. */
export function createSaveOne(deps: {
  sources: Pick<RecipesMethodSources, 'patch' | 'recipes' | 'selectedRecipe' | 'knownTags'>;
  recipesApi: Pick<RecipesApiService, 'create' | 'update'>;
}): RxMethod<SaveRequest> {
  return rxMethod<SaveRequest>(
    pipe(
      tap(() => deps.sources.patch({ isSaving: true, error: null })),
      concatMap(request => {
        const call$ =
          request.mode === 'create'
            ? deps.recipesApi.create(request.input)
            : deps.recipesApi.update(request.id, request.input);
        return call$.pipe(
          tapResponse({
            next: recipe => {
              deps.sources.patch({
                recipes: upsertRecipe(deps.sources.recipes(), recipe),
                selectedRecipe: recipe,
                knownTags: collectUniqueTags([recipe], deps.sources.knownTags()),
                isSaving: false,
                error: null,
              });
              request.onSuccess?.(recipe);
            },
            error: err => {
              deps.sources.patch({ isSaving: false });
              request.onError?.(extractSaveErrorKey(err));
            },
          })
        );
      })
    )
  );
}

/** The deleter: drops the recipe, reconciles selection and tags, and reloads tags when filtered. */
export function createDeleteById(deps: {
  sources: Pick<RecipesMethodSources, 'patch' | 'recipes' | 'selectedRecipe' | 'hasActiveFilters'>;
  recipesApi: Pick<RecipesApiService, 'delete'>;
  loadKnownTags: () => void;
}): RxMethod<RecipesDeleteParams> {
  return rxMethod<RecipesDeleteParams>(
    pipe(
      tap(() => deps.sources.patch({ isDeleting: true, error: null })),
      concatMap(({ id, onSuccess, onError }) =>
        deps.recipesApi.delete(id).pipe(
          tapResponse({
            next: () => {
              const nextRecipes = deps.sources.recipes().filter(recipe => recipe.id !== id);
              const selected = deps.sources.selectedRecipe()?.id === id ? null : deps.sources.selectedRecipe();
              const isUnfiltered = !deps.sources.hasActiveFilters();
              deps.sources.patch({
                recipes: nextRecipes,
                ...(isUnfiltered
                  ? { knownTags: collectUniqueTags(nextRecipes), hasLoadedAllTags: true }
                  : { hasLoadedAllTags: false }),
                selectedRecipe: selected,
                isDeleting: false,
                error: null,
              });
              if (!isUnfiltered) {
                deps.loadKnownTags();
              }
              onSuccess?.();
            },
            error: err => {
              deps.sources.patch({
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
}

/** Filter-state setters and the composite `loadRecipes` entry point. */
export function createFilterActions(deps: {
  sources: Pick<RecipesMethodSources, 'patch' | 'search' | 'slot' | 'tag' | 'hasActiveFilters' | 'hasLoadedAllTags'>;
  loadList: (query: RecipeListQuery) => void;
  loadKnownTags: () => void;
}): Pick<RecipesMethods, 'loadRecipes' | 'setSearch' | 'setSlotFilter' | 'setTagFilter' | 'clearFilters'> {
  return {
    loadRecipes(options?: { ensureAllTags?: boolean }): void {
      deps.loadList(buildListQuery(deps.sources));
      if (options?.ensureAllTags && deps.sources.hasActiveFilters() && !deps.sources.hasLoadedAllTags()) {
        deps.loadKnownTags();
      }
    },

    setSearch(search: string): void {
      if (deps.sources.search() === search) return;
      deps.sources.patch({ search });
      deps.loadList(buildListQuery(deps.sources));
    },

    setSlotFilter(slot: MealSlot | null): void {
      if (deps.sources.slot() === slot) return;
      deps.sources.patch({ slot });
      deps.loadList(buildListQuery(deps.sources));
    },

    setTagFilter(tag: string | null): void {
      if (deps.sources.tag() === tag) return;
      deps.sources.patch({ tag });
      deps.loadList(buildListQuery(deps.sources));
    },

    clearFilters(): void {
      deps.sources.patch({ search: '', slot: null, tag: null });
      deps.loadList({});
    },
  };
}

/** Assembles every `withMethods` action of `RecipesStore` from narrow, typed dependencies. */
export function createRecipesMethods(deps: {
  sources: RecipesMethodSources;
  recipesApi: RecipesApiService;
}): RecipesMethods {
  const { sources, recipesApi } = deps;

  const loadList = createLoadList({ sources, recipesApi });
  const loadKnownTags = createLoadKnownTags({ sources, recipesApi });
  const loadDetail = createLoadDetail({ sources, recipesApi });
  const saveOne = createSaveOne({ sources, recipesApi });
  const deleteById = createDeleteById({ sources, recipesApi, loadKnownTags });

  return {
    ...createFilterActions({ sources, loadList, loadKnownTags }),
    loadRecipeById: id => loadDetail(id),
    clearSelectedRecipe: (): void => sources.patch({ selectedRecipe: null, error: null }),
    createRecipe: (params: RecipesCreateParams): void => {
      saveOne({ mode: 'create', ...params });
    },
    updateRecipe: (params: RecipesUpdateParams): void => {
      saveOne({ mode: 'update', ...params });
    },
    deleteRecipe: (params: RecipesDeleteParams): void => {
      deleteById(params);
    },
  };
}
