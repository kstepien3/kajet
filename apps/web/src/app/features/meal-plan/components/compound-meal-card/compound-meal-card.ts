import { Component, computed, ElementRef, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { calculateCompoundMealMacros } from '@kajet/nutrition-engine';
import type {
  CompoundMealComponent,
  MacroProfile,
  MealPlanEntryResponse,
  RecipeResponse,
} from '@kajet/shared-contracts';
import { MacroPill, RecipePhoto } from '@shared/components';
import { ZenBadge } from '@ui/badge';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { ChefHatIcon, MinusIcon, PlusIcon, RefreshCwIcon, ShoppingBasketIcon } from '@ui/icon/icons';

import { AudioCueService, CookingPaths } from '@/features/cooking';

import { MealPlanPaths } from '../../meal-plan.paths';
import { deriveCompoundCustomLabel } from '../../models/compound-meal.form';
import { resolveComponentMacrosPer100g } from '../../models/compound-meal.macros';
import { createMeasureFormatter } from '../../models/meal-plan-format';
import { CompoundMealBuilderDialogService } from '../../services/compound-meal-builder-dialog.service';
import { SwapAndSuggestDialogService } from '../../services/swap-and-suggest-dialog.service';
import { MealPlanStore } from '../../store/meal-plan.store';
import { MealMoreMenu } from '../meal-more-menu/meal-more-menu';

/** A recipe-linked component whose recipe resolved in the loaded catalogue. */
interface RecipeLink {
  readonly component: CompoundMealComponent;
  readonly recipe: RecipeResponse;
}

/**
 * Compound Meal card: component-count badge, top-level Cook Portions 0.5 stepper, per-component
 * gram steppers (optimistic PATCH, clamped at the component's `stepGrams`), Cooking Mode launch
 * (direct when one component links a Recipe, picker popover when several), and the More menu
 * (Edit meal / Eating Out / Remove).
 */
@Component({
  selector: 'app-compound-meal-card',
  imports: [TranslocoPipe, MacroPill, RecipePhoto, ZenBadge, ZenButton, ZenIcon, MealMoreMenu],
  templateUrl: './compound-meal-card.html',
  styleUrl: './compound-meal-card.scss',
  host: {
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class CompoundMealCard {
  readonly entry = input.required<MealPlanEntryResponse>();
  /** Recipe lookup by id, used to resolve recipe-linked components for Cooking Mode. */
  readonly recipesById = input<Readonly<Record<string, RecipeResponse>>>({});
  readonly isMacroMode = input(false);
  /** The entry's local plan date, used as the Cooking Mode `returnTo` target. */
  readonly planDate = input.required<string>();

  protected readonly components = computed<readonly CompoundMealComponent[]>(() => this.entry().components ?? []);
  protected readonly isEatingOut = computed(() => this.entry().eatingOut);

  protected readonly titleLabel = computed(() => {
    void this.#transloco.activeLang();
    const label = this.entry().customLabel?.trim();
    if (label) return label;
    return deriveCompoundCustomLabel(this.components(), this.#transloco.translate('MEAL_PLAN.COMPOUND_DEFAULT_LABEL'));
  });

  /**
   * Recipe-linked components whose recipe is in the loaded catalogue. Drives the Cook button:
   * one link navigates directly, several open the picker, none disable it.
   */
  protected readonly recipeLinks = computed<readonly RecipeLink[]>(() => {
    const byId = this.recipesById();
    const links: RecipeLink[] = [];
    for (const component of this.components()) {
      const recipeId = component.recipeId;
      if (!recipeId) continue;
      const recipe = byId[recipeId];
      if (recipe) links.push({ component, recipe });
    }
    return links;
  });

  protected readonly cookDisabled = computed(() => this.isEatingOut() || this.recipeLinks().length === 0);
  protected readonly cookDecreaseDisabled = computed(() => this.entry().cookPortions <= 0.5);
  protected readonly pickerOpen = signal(false);

  /**
   * Per-100g macros for every component under the shared policy (issue #53): live recipe
   * macros first when the linked Recipe is resolvable, the stored snapshot as fallback,
   * zero when neither resolves — the same policy the API mapper and the store's
   * `dayMacros` apply. Optimistic — follows gram steppers.
   */
  protected readonly componentMacros = computed<Readonly<Record<string, MacroProfile | null>>>(() => {
    const byId = this.recipesById();
    const resolved: Record<string, MacroProfile | null> = {};
    for (const component of this.components()) {
      resolved[component.id] = resolveComponentMacrosPer100g(component, byId);
    }
    return resolved;
  });

  protected readonly totalMacros = computed(() => {
    if (this.isEatingOut()) return null;
    const resolved = this.componentMacros();
    const withMacros = this.components().map(component => ({
      eatGrams: component.eatGrams,
      macrosPer100g: resolved[component.id] ?? null,
    }));
    return calculateCompoundMealMacros(withMacros);
  });

  protected readonly cookDisplay = computed(() => this.fmt()(this.entry().cookPortions));

  /** Per-component gram readouts and decrement-disabled flags, keyed by component id. */
  protected readonly gramDisplays = computed<Readonly<Record<string, string>>>(() => {
    const displays: Record<string, string> = {};
    for (const component of this.components()) displays[component.id] = this.fmt()(component.eatGrams);
    return displays;
  });

  protected readonly gramDecreaseDisabledByComponentId = computed<Readonly<Record<string, boolean>>>(() => {
    const disabled: Record<string, boolean> = {};
    for (const component of this.components()) disabled[component.id] = component.eatGrams <= component.stepGrams;
    return disabled;
  });

  protected readonly locale = computed(() => {
    void this.#transloco.activeLang();
    return this.#transloco.getActiveLang();
  });

  protected readonly fmt = computed(() => createMeasureFormatter(this.locale()));

  protected readonly chefHatIcon = ChefHatIcon;
  protected readonly minusIcon = MinusIcon;
  protected readonly plusIcon = PlusIcon;
  protected readonly basketIcon = ShoppingBasketIcon;
  protected readonly refreshCwIcon = RefreshCwIcon;

  readonly #elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly #router = inject(Router);
  readonly #audioCue = inject(AudioCueService);
  readonly #transloco = inject(TranslocoService);
  readonly #builderDialog = inject(CompoundMealBuilderDialogService);
  readonly #swapAndSuggest = inject(SwapAndSuggestDialogService);
  readonly #store = inject(MealPlanStore);

  stepGrams(componentId: string, direction: 1 | -1): void {
    this.#store.stepComponentGrams(this.entry().id, componentId, direction);
  }

  decreaseCookPortions(): void {
    this.#store.stepCookPortions(this.entry().id, -1);
  }

  increaseCookPortions(): void {
    this.#store.stepCookPortions(this.entry().id, 1);
  }

  onCookClick(): void {
    const links = this.recipeLinks();
    if (links.length === 1) {
      this.pickerOpen.set(false);
      this.#startCooking(links[0].recipe);
      return;
    }
    if (links.length > 1) this.pickerOpen.update(open => !open);
  }

  pickCookRecipe(link: RecipeLink): void {
    this.pickerOpen.set(false);
    this.#startCooking(link.recipe);
  }

  editMeal(): void {
    this.#builderDialog.openEdit(this.entry());
  }

  toggleEatingOut(): void {
    this.#store.toggleEatingOut(this.entry().id, !this.entry().eatingOut);
  }

  removeEntry(): void {
    this.#store.removeEntry(this.entry().id);
  }

  onDocumentClick(event: Event): void {
    if (!this.pickerOpen()) return;
    const target = event.target;
    if (target instanceof Node && !this.#elementRef.nativeElement.contains(target)) {
      this.pickerOpen.set(false);
    }
  }

  /** Slice 5B swap (issue #73): offered on Compound Meal cards, Eating Out ones included. */
  protected openSwapDialog(): void {
    const entry = this.entry();
    this.#swapAndSuggest.openSwap(this.planDate(), entry.id, entry.slot);
  }

  /** Launches Cooking Mode with the existing launch-state contract (`history.state`). */
  #startCooking(recipe: RecipeResponse): void {
    // Unlock the timer chime inside this user gesture (browser autoplay policy).
    this.#audioCue.unlock();
    void this.#router.navigate([`/${CookingPaths.ROOT}`, recipe.id], {
      state: {
        cookPortions: this.entry().cookPortions,
        returnTo: `/${MealPlanPaths.ROOT}?date=${this.planDate()}`,
      },
    });
  }
}
