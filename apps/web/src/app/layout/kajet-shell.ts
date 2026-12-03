import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { AppShell, type ShellNavItem } from '@shared/layouts/app-shell';
import { BookOpenIcon, CalendarDaysIcon, PlusIcon, ShoppingBasketIcon, UserRoundIcon } from '@ui/icon/icons';

import { AuthStore } from '@/core/auth';
import { MealPlanPaths } from '@/features/meal-plan';
import { ProfilePaths } from '@/features/profile';
import { AddRecipeDialogService, RecipesPaths } from '@/features/recipes';
import { ShoppingListPaths } from '@/features/shopping-list';

const DESKTOP_NAV_ITEMS: readonly ShellNavItem[] = [
  {
    key: 'meal-plan',
    path: `/${MealPlanPaths.ROOT}`,
    labelKey: marker('NAV.MEAL_PLAN'),
    shortLabelKey: marker('NAV.PLAN_SHORT'),
    icon: CalendarDaysIcon,
  },
  {
    key: 'recipes',
    path: `/${RecipesPaths.ROOT}`,
    labelKey: marker('NAV.RECIPES'),
    shortLabelKey: marker('NAV.RECIPES_SHORT'),
    icon: BookOpenIcon,
    exact: true,
  },
  {
    key: 'shopping-list',
    path: `/${ShoppingListPaths.ROOT}`,
    labelKey: marker('NAV.SHOPPING_LIST'),
    shortLabelKey: marker('NAV.SHOPPING_SHORT'),
    icon: ShoppingBasketIcon,
  },
  {
    key: 'profile',
    path: `/${ProfilePaths.ROOT}`,
    labelKey: marker('NAV.PROFILE'),
    shortLabelKey: marker('NAV.PROFILE_SHORT'),
    icon: UserRoundIcon,
  },
];

const MOBILE_BOTTOM_NAV_ITEMS: readonly ShellNavItem[] = [
  DESKTOP_NAV_ITEMS[0],
  DESKTOP_NAV_ITEMS[1],
  {
    key: 'add-recipe',
    labelKey: marker('NAV.ADD_RECIPE'),
    shortLabelKey: marker('NAV.ADD_SHORT'),
    icon: PlusIcon,
    isPrimaryAction: true,
  },
  DESKTOP_NAV_ITEMS[2],
  DESKTOP_NAV_ITEMS[3],
];

@Component({
  selector: 'app-kajet-shell',
  imports: [AppShell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <zen-app-shell
      [desktopNavItems]="desktopNavItems"
      [displayName]="displayName()"
      [householdName]="householdName()"
      [initials]="initials()"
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
  readonly #authStore = inject(AuthStore);
  readonly #addRecipeDialog = inject(AddRecipeDialogService);

  readonly desktopNavItems = DESKTOP_NAV_ITEMS;
  readonly mobileNavItems = MOBILE_BOTTOM_NAV_ITEMS;
  readonly profilePath = `/${ProfilePaths.ROOT}`;

  readonly displayName = this.#authStore.displayName;
  readonly initials = this.#authStore.initials;
  readonly householdName = computed(() => this.#authStore.activeHousehold()?.name ?? null);
  readonly isMacroMode = this.#authStore.isMacroMode;
  readonly isUpdatingMode = this.#authStore.isUpdatingProfile;

  openAddRecipeDialog(): void {
    this.#addRecipeDialog.open();
  }

  toggleAppMode(): void {
    if (this.isUpdatingMode()) {
      return;
    }
    this.#authStore.toggleAppMode();
  }

  logout(): void {
    this.#authStore.logout();
  }
}
