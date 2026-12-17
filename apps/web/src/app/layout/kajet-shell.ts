import { Component, computed, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppShell } from '@shared/layouts/app-shell';
import { ZenDialogService } from '@ui/dialog';
import { ZenToastService } from '@ui/toast';

import { AuthStore } from '@/core/auth';
import { ActiveCookingBanner, confirmDiscardCookingSession, CookingSessionStore } from '@/features/cooking';
import { ProfilePaths } from '@/features/profile';
import { AddRecipeDialogService } from '@/features/recipes';

import { DESKTOP_NAV_ITEMS, MOBILE_BOTTOM_NAV_ITEMS } from './kajet-shell.constants';

@Component({
  selector: 'app-kajet-shell',
  imports: [ActiveCookingBanner, AppShell, TranslocoPipe],
  templateUrl: './kajet-shell.html',
})
export default class KajetShell {
  readonly desktopNavItems = DESKTOP_NAV_ITEMS;
  readonly mobileNavItems = MOBILE_BOTTOM_NAV_ITEMS;
  readonly profilePath = `/${ProfilePaths.ROOT}`;

  readonly displayName = computed(() => this.#authStore.displayName());
  readonly hasActiveHousehold = computed(() => this.#authStore.activeHousehold() !== null);
  readonly isMacroMode = computed(() => this.#authStore.isMacroMode());
  readonly isUpdatingMode = computed(() => this.#authStore.isUpdatingProfile());
  readonly activeCookingBanner = computed(() => this.#cookingSession.activeCookingBanner());

  readonly #authStore = inject(AuthStore);
  readonly #addRecipeDialog = inject(AddRecipeDialogService);
  readonly #cookingSession = inject(CookingSessionStore);
  readonly #dialog = inject(ZenDialogService);
  readonly #toast = inject(ZenToastService);
  readonly #transloco = inject(TranslocoService);

  constructor() {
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

  async dismissCookingSession(): Promise<void> {
    if (await confirmDiscardCookingSession(this.#dialog, this.#transloco)) {
      this.#cookingSession.clearSession();
    }
  }
}
