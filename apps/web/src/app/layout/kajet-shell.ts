import { Component, computed, effect, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { filter, map, startWith } from 'rxjs';

import { AuthStore } from '@/core/auth';
import {
  ActiveCookingBanner,
  type ActiveCookingBannerView,
  buildActiveCookingBannerView,
  confirmDiscardCookingSession,
  CookingSessionStore,
} from '@/features/cooking';
import { MacroFooter, type MacroFooterGoals, MealPlanPaths, MealPlanStore } from '@/features/meal-plan';
import { ProfilePaths } from '@/features/profile/profile.paths';
import { AddRecipeDialogService } from '@/features/recipes';
import { ManualItemBar, ShoppingListStore } from '@/features/shopping-list';
import { ShoppingListPaths } from '@/features/shopping-list/shopping-list.paths';
import type { IngredientUnit, SupermarketAisle } from '@kajet/shared-contracts';
import { AppShell, type ShellNavItem } from '@shared/layouts/app-shell';
import { ZenDialogService } from '@ui/dialog';
import { ZenToastService } from '@ui/toast';

import { DESKTOP_NAV_ITEMS, MOBILE_BOTTOM_NAV_ITEMS } from './kajet-shell.constants';

@Component({
  selector: 'app-kajet-shell',
  imports: [ActiveCookingBanner, AppShell, MacroFooter, ManualItemBar, TranslocoPipe],
  templateUrl: './kajet-shell.html',
})
export default class KajetShell {
  readonly desktopNavItems = computed(() =>
    this.#withShoppingListBadge(DESKTOP_NAV_ITEMS, this.#shoppingListStore.toBuyCount())
  );
  readonly mobileNavItems = computed(() =>
    this.#withShoppingListBadge(MOBILE_BOTTOM_NAV_ITEMS, this.#shoppingListStore.toBuyCount())
  );
  readonly profilePath = `/${ProfilePaths.ROOT}`;

  readonly displayName = computed(() => this.#authStore.displayName());
  readonly hasActiveHousehold = computed(() => this.#authStore.activeHousehold() !== null);
  readonly isMacroMode = computed(() => this.#authStore.isMacroMode());
  readonly isUpdatingMode = computed(() => this.#authStore.isUpdatingProfile());

  /** Docked MacroFooter: exact Meal Plan route (ignoring query/hash) in Macro Mode only. */
  readonly showMacroFooter = computed(() => {
    if (!this.isMacroMode()) return false;
    const path = this.#currentUrl().split(/[?#]/, 1)[0];
    return path === `/${MealPlanPaths.ROOT}`;
  });

  readonly macroFooterGoals = computed<MacroFooterGoals>(() => {
    const user = this.#authStore.user();
    return {
      kcal: user?.dailyKcalGoal ?? null,
      proteinG: user?.dailyProteinGoal ?? null,
      carbsG: user?.dailyCarbsGoal ?? null,
      fatG: user?.dailyFatGoal ?? null,
    };
  });

  readonly selectedDayEntries = computed(() => this.#mealPlanStore.selectedDayEntries());

  readonly selectedPlanDate = computed(() => this.#mealPlanStore.selectedDate() ?? '');

  /** Docked quick-add/edit bar: exact Shopping List route (ignoring query/hash). */
  readonly showShoppingQuickBar = computed(() => {
    const path = this.#currentUrl().split(/[?#]/, 1)[0];
    return path === `/${ShoppingListPaths.ROOT}`;
  });

  /** The manual item the store points the quick bar at, resolved from the live list. */
  readonly editingManualItem = computed(() => {
    const id = this.#shoppingListStore.editingManualItemId();
    if (!id) return null;
    return this.#shoppingListStore.items().find(item => item.id === id && item.isManual) ?? null;
  });

  readonly activeCookingBanner = computed<ActiveCookingBannerView | null>(() => {
    if (!this.#cookingSession.hasActiveSession()) return null;
    void this.#transloco.activeLang();
    return buildActiveCookingBannerView({
      recipe: this.#cookingSession.recipe(),
      currentStep: this.#cookingSession.currentStep(),
      currentStepIndex: this.#cookingSession.currentStepIndex(),
      totalSteps: this.#cookingSession.totalSteps(),
      timers: this.#cookingSession.timers(),
      steps: this.#cookingSession.steps(),
      remainingFor: timer => this.#cookingSession.timerRemainingSeconds(timer),
      translate: (key, params) => this.#transloco.translate(key, params),
    });
  });

  readonly #authStore = inject(AuthStore);
  readonly #addRecipeDialog = inject(AddRecipeDialogService);
  readonly #cookingSession = inject(CookingSessionStore);
  readonly #mealPlanStore = inject(MealPlanStore);
  readonly #shoppingListStore = inject(ShoppingListStore);
  readonly #dialog = inject(ZenDialogService);
  readonly #router = inject(Router);
  readonly #toast = inject(ZenToastService);
  readonly #transloco = inject(TranslocoService);
  private readonly quickBarForm = viewChild(ManualItemBar);

  #shoppingListHydrated = false;

  readonly #currentUrl = toSignal(
    this.#router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects),
      startWith(this.#router.url)
    ),
    { initialValue: this.#router.url }
  );

  constructor() {
    this.#cookingSession.hydratePersistedSession();
    effect(() => {
      if (this.#shoppingListHydrated || this.#authStore.user() === null) return;
      this.#shoppingListHydrated = true;
      this.#shoppingListStore.hydrate();
    });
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

  /** Routes the docked quick bar's submit into create or edit mode and refreshes the list. */
  onQuickBarSubmit(model: { name: string; quantity: number; unit: IngredientUnit; aisle: SupermarketAisle }): void {
    const editing = this.editingManualItem();
    if (editing) {
      this.#shoppingListStore.updateManualItem({
        id: editing.id,
        name: model.name,
        quantity: model.quantity,
        unit: model.unit,
        aisle: model.aisle,
        onSuccess: () => {
          this.#shoppingListStore.cancelEditingManualItem();
          this.#shoppingListStore.refreshSilently();
        },
      });
      return;
    }
    this.#shoppingListStore.createManualItem({
      anchorDate: this.#shoppingListStore.anchorDate(),
      ...model,
      onSuccess: () => {
        this.quickBarForm()?.reset();
        this.#shoppingListStore.refreshSilently();
      },
    });
  }

  onQuickBarCancel(): void {
    this.#shoppingListStore.cancelEditingManualItem();
  }

  async dismissCookingSession(): Promise<void> {
    if (await confirmDiscardCookingSession(this.#dialog, this.#transloco)) {
      this.#cookingSession.clearSession();
    }
  }

  /** Spreads the live "to buy" count onto the Shopping List nav entry so both shells show one badge. */
  #withShoppingListBadge(items: readonly ShellNavItem[], count: number): readonly ShellNavItem[] {
    const path = `/${ShoppingListPaths.ROOT}`;
    return items.map(item => (item.path === path ? { ...item, badge: count } : item));
  }
}
