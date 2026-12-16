import { inject, Injectable } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

/**
 * Counts the in-app navigations that completed since page load. The router's initial
 * navigation — the one a full page load (F5) or a direct visit performs — is skipped, so
 * landing directly on a route never counts as history to go back to. Cooking Mode's
 * Minimize uses this to choose between `history.back()` and its resolved return target.
 */
@Injectable({ providedIn: 'root' })
export class NavigationHistoryService {
  readonly #router = inject(Router);
  #navigations = 0;

  constructor() {
    // The initial navigation runs from the bootstrap listener, after every app
    // initializer; `navigated` tells whether it already completed before this
    // service was constructed (a lazy injection after load).
    let skipInitialNavigationEnd = !this.#router.navigated;
    this.#router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => {
        if (skipInitialNavigationEnd) {
          skipInitialNavigationEnd = false;
          return;
        }
        this.#navigations += 1;
      });
  }

  /** True once at least one in-app navigation completed since page load. */
  get hasInAppHistory(): boolean {
    return this.#navigations > 0;
  }
}
