import { computed, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';

import { signalStoreDevtools } from '@/core/devtools';
import { LocalStorageService } from '@/core/storage';
import { todayLocalString } from '@/features/meal-plan';
import { ZenToastService } from '@ui/toast';

import { ShoppingListApiService } from '../services/shopping-list-api.service';
import { createShoppingListEditing, createShoppingListMethods } from './shopping-list.store.methods';
import { defaultSelectedDates, selectedDatesKey } from './shopping-list.store.selection';
import type { ShoppingListMethodSources, ShoppingListState } from './shopping-list.store.types';

export const ShoppingListStore = signalStore(
  { providedIn: 'root' },
  withState((): ShoppingListState => {
    const anchorDate = todayLocalString();
    const storage = inject(LocalStorageService);
    const stored = storage.getItem(selectedDatesKey(anchorDate));
    let selectedDates = defaultSelectedDates(anchorDate);
    if (stored) {
      try {
        const parsed: unknown = JSON.parse(stored);
        if (
          Array.isArray(parsed) &&
          parsed.length > 0 &&
          parsed.every((entry): entry is string => typeof entry === 'string')
        ) {
          selectedDates = parsed;
        }
      } catch {
        // corrupt stored selection falls back to the default 7-day window
      }
    }
    return {
      anchorDate,
      visibleWindowStart: anchorDate,
      selectedDates,
      items: [],
      pantryStaples: [],
      plannedMealsCount: 0,
      dayMealCounts: {},
      editingManualItemId: null,
      loading: false,
      saving: false,
      error: null,
    };
  }),
  withComputed(({ items }) => ({
    toBuyCount: computed(() => items().filter(item => !item.checked).length),
  })),
  withMethods(
    (
      store,
      api = inject(ShoppingListApiService),
      storage = inject(LocalStorageService),
      toast = inject(ZenToastService),
      transloco = inject(TranslocoService)
    ) => {
      const sources: ShoppingListMethodSources = {
        patch: partial => patchState(store, partial),
        items: store.items,
        selectedDates: store.selectedDates,
        anchorDate: store.anchorDate,
        visibleWindowStart: store.visibleWindowStart,
        editingManualItemId: store.editingManualItemId,
      };
      return {
        ...createShoppingListMethods({ sources, api, storage, toast, transloco }),
        ...createShoppingListEditing({ sources }),
      };
    }
  ),
  withHooks({
    onInit(store) {
      signalStoreDevtools('ShoppingListStore', store);
    },
  })
);
