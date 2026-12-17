import { Component, computed, inject, OnInit } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppShell } from '@shared/layouts/app-shell';
import { ZenToastService } from '@ui/toast';

import { AuthStore } from '@/core/auth';
import { CookingSessionStore } from '@/features/cooking';
import { ProfilePaths } from '@/features/profile';
import { AddRecipeDialogService } from '@/features/recipes';

import { DESKTOP_NAV_ITEMS, MOBILE_BOTTOM_NAV_ITEMS } from './kajet-shell.constants';

@Component({
  selector: 'app-kajet-shell',
  imports: [AppShell, TranslocoPipe],
  templateUrl: './kajet-shell.html',
})
export default class KajetShell implements OnInit {
  readonly desktopNavItems = DESKTOP_NAV_ITEMS;
  readonly mobileNavItems = MOBILE_BOTTOM_NAV_ITEMS;
  readonly profilePath = `/${ProfilePaths.ROOT}`;

  readonly displayName = computed(() => this.#authStore.displayName());
  readonly hasActiveHousehold = computed(() => this.#authStore.activeHousehold() !== null);
  readonly isMacroMode = computed(() => this.#authStore.isMacroMode());
  readonly isUpdatingMode = computed(() => this.#authStore.isUpdatingProfile());

  readonly #authStore = inject(AuthStore);
  readonly #addRecipeDialog = inject(AddRecipeDialogService);
  readonly #cookingSession = inject(CookingSessionStore);
  readonly #toast = inject(ZenToastService);
  readonly #transloco = inject(TranslocoService);

  ngOnInit(): void {
    // Shell-bootstrap hydration: the persisted cooking session (and its ticking timers) must
    // survive a reload on any app-shell route; a no-op when nothing is stored. Kept out of the
    // constructor so instantiation stays side-effect-free; an app-wide initializer is not an
    // option here (it would import the lazily loaded cooking feature eagerly, and on /cook/:id
    // it would race the view's own launch). The store's one-attempt guard covers shell remounts.
    this.#cookingSession.hydratePersistedSession();
  }

  openAddRecipeDialog(): void {
    this.#addRecipeDialog.open();
  }

  toggleAppMode(): void {
    if (this.isUpdatingMode()) return;
    this.#authStore.toggleAppMode({
      onError: () => {
        this.#toast.error(this.#transloco.translate('ERRORS.UPDATE_FAILED'));
      },
    });
  }

  logout(): void {
    this.#authStore.logout();
  }
}
