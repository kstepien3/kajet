import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppShell } from '@shared/layouts/app-shell';
import { ZenDialogService } from '@ui/dialog';
import { ZenToastService } from '@ui/toast';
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

import { DESKTOP_NAV_ITEMS, MOBILE_BOTTOM_NAV_ITEMS } from './kajet-shell.constants';

@Component({
  selector: 'app-kajet-shell',
  imports: [ActiveCookingBanner, AppShell, MacroFooter, TranslocoPipe],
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

  /** Docked MacroFooter: exact Meal Plan route (ignoring query/hash) + Macro Mode only (Slice 4C). */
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

  /** The docked MacroFooter opens its Lighter dialog against the store's selected day. */
  readonly selectedPlanDate = computed(() => this.#mealPlanStore.selectedDate() ?? '');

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
  readonly #dialog = inject(ZenDialogService);
  readonly #router = inject(Router);
  readonly #toast = inject(ZenToastService);
  readonly #transloco = inject(TranslocoService);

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
