import { SELECTED_DATES_STORAGE_PREFIX } from '../store/shopping-list.store.selection';

/** Removes every per-anchor selected-date key; the shared jsdom localStorage leaks between spec files. */
export function clearSelectedDatesStorage(): void {
  Object.keys(window.localStorage)
    .filter(key => key.startsWith(SELECTED_DATES_STORAGE_PREFIX))
    .forEach(key => window.localStorage.removeItem(key));
}
