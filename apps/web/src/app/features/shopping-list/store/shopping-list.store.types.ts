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
  loading: boolean;
  saving: boolean;
  /** Translated-error i18n key for the last failed mutation; `null` when healthy. */
  error: string | null;
}

/** Signal-accessor view of the state the method factories read and mutate. */
export interface ShoppingListMethodSources {
  patch: (partial: Partial<ShoppingListState>) => void;
  items: () => readonly ShoppingListItem[];
  selectedDates: () => string[];
  anchorDate: () => string;
  visibleWindowStart: () => string;
}

/** Narrow, typed dependencies shared by the `shopping-list.store.methods` factories. */
export interface ShoppingListMethodsDeps {
  sources: ShoppingListMethodSources;
  api: Pick<ShoppingListApiService, 'list' | 'listStaples' | 'create' | 'update' | 'remove'>;
  storage: Pick<LocalStorageService, 'setItem'>;
  toast: Pick<ZenToastService, 'error'>;
  transloco: Pick<TranslocoService, 'translate'>;
}

/** Parameters of the store's `createManualItem` action. */
export interface ShoppingListCreateManualItemParams {
  anchorDate: string;
  name: string;
  quantity: number;
  unit: IngredientUnit;
  aisle: SupermarketAisle;
  onSuccess?: (item: ShoppingListItem) => void;
  onError?: () => void;
}

/** Parameters of the store's `updateManualItem` action. */
export interface ShoppingListUpdateManualItemParams {
  id: string;
  name?: string;
  quantity?: number;
  unit?: IngredientUnit;
  aisle?: SupermarketAisle;
  checked?: boolean;
  onSuccess?: (item: ShoppingListItem) => void;
  onError?: () => void;
}

/** Parameters of the store's `deleteManualItem` action. */
export interface ShoppingListDeleteManualItemParams {
  id: string;
  onSuccess?: () => void;
  onError?: () => void;
}

/** The store's full `withMethods` surface, assembled from the factories in `shopping-list.store.methods`. */
export interface ShoppingListMethods {
  hydrate: () => void;
  refreshSilently: () => void;
  shiftWindow: (days: number) => void;
  toggleDate: (date: string) => void;
  setChecked: (item: ShoppingListItem, checked: boolean) => void;
  createManualItem: (params: ShoppingListCreateManualItemParams) => void;
  updateManualItem: (params: ShoppingListUpdateManualItemParams) => void;
  deleteManualItem: (params: ShoppingListDeleteManualItemParams) => void;
}
