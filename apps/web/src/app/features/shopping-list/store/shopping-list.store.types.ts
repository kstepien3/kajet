import type { TranslocoService } from '@jsverse/transloco';

import type { LocalStorageService } from '@/core/storage';
import type { IngredientUnit, PantryStaple, ShoppingListItem, SupermarketAisle } from '@kajet/shared-contracts';
import type { ZenToastService } from '@ui/toast';

import type { ShoppingListApiService } from '../services/shopping-list-api.service';

/** Rolling-window selection state for the Shopping List, keyed per local `anchorDate`. */
export interface ShoppingListState {
  /** Local `YYYY-MM-DD` the rolling window is anchored to; never earlier than today. */
  anchorDate: string;
  /** First `YYYY-MM-DD` of the visible 7-day strip shown by the day navigator. */
  visibleWindowStart: string;
  /** Dates whose aggregated Meal Plan Entries feed the Shopping List; persisted per anchorDate. */
  selectedDates: string[];
  items: readonly ShoppingListItem[];
  pantryStaples: readonly PantryStaple[];
  plannedMealsCount: number;
  dayMealCounts: Record<string, number>;
  /** Id of the manual item the docked quick bar edits; `null` while the bar adds. */
  editingManualItemId: string | null;
  loading: boolean;
  saving: boolean;
  /** Translated-error i18n key for the last list-load failure; `null` when healthy. */
  error: string | null;
}

/** Live fetch closure plus a predicate telling whether the list loaded successfully at least once. */
export interface ShoppingListFetchState {
  fetch: (showLoading: boolean) => void;
  hasLoaded: () => boolean;
}

/** Signal-accessor view of the state the method factories read and mutate. */
export interface ShoppingListMethodSources {
  patch: (partial: Partial<ShoppingListState>) => void;
  items: () => readonly ShoppingListItem[];
  selectedDates: () => string[];
  anchorDate: () => string;
  visibleWindowStart: () => string;
  editingManualItemId: () => string | null;
}

/** Narrow, typed dependencies shared by the `shopping-list.store.methods` factories. */
export interface ShoppingListMethodsDeps {
  sources: ShoppingListMethodSources;
  api: Pick<
    ShoppingListApiService,
    | 'list'
    | 'listStaples'
    | 'create'
    | 'update'
    | 'remove'
    | 'createStaple'
    | 'updateStaple'
    | 'deleteStaple'
    | 'addStapleToList'
  >;
  storage: Pick<LocalStorageService, 'setItem'>;
  toast: Pick<ZenToastService, 'error' | 'success'>;
  transloco: Pick<TranslocoService, 'translate'>;
}

/** Editable fields shared by the manual-item form model and the store's manual-item params. */
export interface ManualItemFields {
  name: string;
  quantity: number;
  unit: IngredientUnit;
  aisle: SupermarketAisle;
}

/** Editable fields shared by the pantry-staple form model and the store's staple params. */
export interface PantryStapleFields {
  name: string;
  aisle: SupermarketAisle;
  defaultQuantity: number;
  defaultUnit: IngredientUnit;
}

/** Parameters of the store's `createManualItem` action. */
export interface ShoppingListCreateManualItemParams extends ManualItemFields {
  anchorDate: string;
  onSuccess?: (item: ShoppingListItem) => void;
}

/** Parameters of the store's `updateManualItem` action. */
export interface ShoppingListUpdateManualItemParams extends Partial<ManualItemFields> {
  id: string;
  checked?: boolean;
  onSuccess?: (item: ShoppingListItem) => void;
}

/** Parameters of the store's `deleteManualItem` action. */
export interface ShoppingListDeleteManualItemParams {
  id: string;
  onSuccess?: () => void;
}

/** Parameters of the store's `createStaple` action. */
export interface ShoppingListCreateStapleParams extends PantryStapleFields {
  onSuccess?: (staple: PantryStaple) => void;
}

/** Parameters of the store's `updateStaple` action; the staple form always submits every field. */
export interface ShoppingListUpdateStapleParams extends PantryStapleFields {
  id: string;
  onSuccess?: (staple: PantryStaple) => void;
}

/** Parameters of the store's `deleteStaple` action. */
export interface ShoppingListDeleteStapleParams {
  id: string;
  onSuccess?: () => void;
}

/** Parameters of the store's `addStapleToList` action. */
export interface ShoppingListAddStapleToListParams {
  id: string;
  anchorDate: string;
  onSuccess?: (staple: PantryStaple) => void;
}

/** The store's full `withMethods` surface, assembled from the factories in `shopping-list.store.methods`. */
export interface ShoppingListMethods {
  hydrate: () => void;
  /** Hydrates when no successful load has happened yet; otherwise refreshes silently. */
  ensureLoaded: () => void;
  refreshSilently: () => void;
  shiftWindow: (weeks: number) => void;
  toggleDate: (date: string) => void;
  setChecked: (item: ShoppingListItem, checked: boolean) => void;
  createManualItem: (params: ShoppingListCreateManualItemParams) => void;
  updateManualItem: (params: ShoppingListUpdateManualItemParams) => void;
  deleteManualItem: (params: ShoppingListDeleteManualItemParams) => void;
  createStaple: (params: ShoppingListCreateStapleParams) => void;
  updateStaple: (params: ShoppingListUpdateStapleParams) => void;
  deleteStaple: (params: ShoppingListDeleteStapleParams) => void;
  addStapleToList: (params: ShoppingListAddStapleToListParams) => void;
  /** Points the docked quick bar at a manual item for editing. */
  beginEditingManualItem: (id: string) => void;
  /** Returns the docked quick bar to add mode. */
  cancelEditingManualItem: () => void;
}
