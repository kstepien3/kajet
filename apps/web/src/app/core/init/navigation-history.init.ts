import { inject } from '@angular/core';

import { NavigationHistoryService } from '../navigation-history.service';

/**
 * Eagerly constructs the navigation-history tracker so its NavigationEnd counting starts
 * at page load, not at the first injection (Cooking Mode's Minimize relies on it).
 */
export function initializeNavigationHistory(): () => void {
  return () => {
    inject(NavigationHistoryService);
  };
}
