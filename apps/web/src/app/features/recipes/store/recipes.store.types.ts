import type { CreateRecipeInput, MealSlot, RecipeResponse, UpdateRecipeInput } from '@kajet/shared-contracts';

export interface RecipesState {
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

/**
 * Signal-accessor view of the state the method factories read and mutate (the RecipesStore
 * itself satisfies it), so every factory takes narrow, typed deps instead of the store.
 */
export interface RecipesMethodSources {
  patch: (partial: Partial<RecipesState>) => void;
  recipes: () => readonly RecipeResponse[];
  knownTags: () => readonly string[];
  hasLoadedAllTags: () => boolean;
  selectedRecipe: () => RecipeResponse | null;
  search: () => string;
  slot: () => MealSlot | null;
  tag: () => string | null;
  hasActiveFilters: () => boolean;
}

/** Success/error callbacks shared by the store's save actions. */
export interface RecipesSaveParams {
  onSuccess?: (recipe: RecipeResponse) => void;
  onError?: (errorKey: string) => void;
}

/** Parameters of the store's `createRecipe` action. */
export interface RecipesCreateParams extends RecipesSaveParams {
  input: CreateRecipeInput;
}

/** Parameters of the store's `updateRecipe` action. */
export interface RecipesUpdateParams extends RecipesSaveParams {
  id: string;
  input: UpdateRecipeInput;
}

/** Parameters of the store's `deleteRecipe` action. */
export interface RecipesDeleteParams {
  id: string;
  onSuccess?: () => void;
  onError?: (err: unknown) => void;
}

/** Discriminated save request shared by `createRecipe` and `updateRecipe`. */
export type SaveRequest = (
  | { readonly mode: 'create'; readonly input: CreateRecipeInput }
  | { readonly mode: 'update'; readonly id: string; readonly input: UpdateRecipeInput }
) &
  RecipesSaveParams;

/** The store's full `withMethods` surface, assembled from the factories in `recipes.store.methods`. */
export interface RecipesMethods {
  loadRecipes: (options?: { ensureAllTags?: boolean }) => void;
  setSearch: (search: string) => void;
  setSlotFilter: (slot: MealSlot | null) => void;
  setTagFilter: (tag: string | null) => void;
  clearFilters: () => void;
  loadRecipeById: (id: string) => void;
  clearSelectedRecipe: () => void;
  createRecipe: (params: RecipesCreateParams) => void;
  updateRecipe: (params: RecipesUpdateParams) => void;
  deleteRecipe: (params: RecipesDeleteParams) => void;
}
