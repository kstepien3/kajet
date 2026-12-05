import { Component, computed, inject } from '@angular/core';
import { AppShell } from '@shared/layouts/app-shell';

import { AuthStore } from '@/core/auth';
import { ProfilePaths } from '@/features/profile';
import { AddRecipeDialogService } from '@/features/recipes';

import { DESKTOP_NAV_ITEMS, MOBILE_BOTTOM_NAV_ITEMS } from './kajet-shell.constants';

@Component({
  selector: 'app-kajet-shell',
  imports: [AppShell],
  template: `
    <zen-app-shell
      [desktopNavItems]="desktopNavItems"
      [displayName]="displayName()"
      [householdName]="householdName()"
      [isMacroMode]="isMacroMode()"
      [isUpdatingMode]="isUpdatingMode()"
      [mobileNavItems]="mobileNavItems"
      [profilePath]="profilePath"
      (addRecipe)="openAddRecipeDialog()"
      (signOut)="logout()"
      (toggleMode)="toggleAppMode()"
    />
  `,
})
export default class KajetShell {
  readonly desktopNavItems = DESKTOP_NAV_ITEMS;
  readonly mobileNavItems = MOBILE_BOTTOM_NAV_ITEMS;
  readonly profilePath = `/${ProfilePaths.ROOT}`;

  readonly displayName = computed(() => this.#authStore.displayName());
  readonly householdName = computed(() => this.#authStore.activeHousehold()?.name ?? null);
  readonly isMacroMode = computed(() => this.#authStore.isMacroMode());
  readonly isUpdatingMode = computed(() => this.#authStore.isUpdatingProfile());

  readonly #authStore = inject(AuthStore);
  readonly #addRecipeDialog = inject(AddRecipeDialogService);

  openAddRecipeDialog(): void {
    this.#addRecipeDialog.open();
  }

  toggleAppMode(): void {
    if (this.isUpdatingMode()) return;
    this.#authStore.toggleAppMode();
  }

  logout(): void {
    this.#authStore.logout();
  }
}
