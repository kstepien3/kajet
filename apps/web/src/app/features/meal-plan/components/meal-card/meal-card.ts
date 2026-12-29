import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { AudioCueService, CookingPaths } from '@/features/cooking';
import { convertEatAmount, getDirectEatStep } from '@kajet/nutrition-engine';
import type { MealPlanEntryResponse, RecipeResponse } from '@kajet/shared-contracts';
import { EatUnitSchema } from '@kajet/shared-contracts';
import {
  createMeasureFormatter,
  eatUnitLabelKey,
  eatUnitOptions,
  injectActiveLocale,
  MacroPill,
  RecipePhoto,
} from '@shared/components';
import { ShortDurationPipe } from '@shared/pipes';
import { ZenBadge } from '@ui/badge';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import {
  ChefHatIcon,
  ClockIcon,
  FlameIcon,
  MinusIcon,
  PlusIcon,
  RefreshCwIcon,
  ShoppingBasketIcon,
  Trash2Icon,
} from '@ui/icon/icons';
import { ZenSelect } from '@ui/select';

import { MealPlanPaths } from '../../meal-plan.paths';
import { SwapAndSuggestDialogService } from '../../services/swap-and-suggest-dialog.service';
import { MealPlanStore } from '../../store/meal-plan.store';
import { MealMoreMenu } from '../meal-more-menu/meal-more-menu';

/**
 * Dual-Portion recipe card for one Meal Plan Entry: Cook Portions stepper (both modes),
 * Eat Portions stepper + unit select (Macro Mode only), personal macros, Cooking Mode
 * launch, and the More menu (Eating Out / Remove). `recipe === null` marks a deleted-recipe
 * history row: a read-only card showing `customLabel` with Remove only.
 */
@Component({
  selector: 'app-meal-card',
  imports: [
    TranslocoPipe,
    ShortDurationPipe,
    ZenBadge,
    ZenButton,
    ZenIcon,
    ZenSelect,
    MacroPill,
    RecipePhoto,
    MealMoreMenu,
  ],
  templateUrl: './meal-card.html',
  styleUrl: './meal-card.scss',
})
export class MealCard {
  readonly entry = input.required<MealPlanEntryResponse>();
  /** The entry's recipe; `null` only for deleted-recipe history rows (`recipeId === null`). */
  readonly recipe = input<RecipeResponse | null>(null);
  readonly isMacroMode = input(false);
  /** The entry's local plan date, used as the Cooking Mode `returnTo` target. */
  readonly planDate = input.required<string>();

  protected readonly isDeletedRecipe = computed(() => this.entry().recipeId === null);
  protected readonly isEatingOut = computed(() => this.entry().eatingOut);
  protected readonly cookDecreaseDisabled = computed(() => this.entry().cookPortions <= 0.5);
  protected readonly showUnitSelect = computed(() => this.availableUnits().length > 1);

  protected readonly chefHatIcon = ChefHatIcon;
  protected readonly clockIcon = ClockIcon;
  protected readonly flameIcon = FlameIcon;
  protected readonly minusIcon = MinusIcon;
  protected readonly plusIcon = PlusIcon;
  protected readonly basketIcon = ShoppingBasketIcon;
  protected readonly trashIcon = Trash2Icon;
  protected readonly refreshCwIcon = RefreshCwIcon;

  protected readonly locale = injectActiveLocale();

  protected readonly fmt = computed(() => createMeasureFormatter(this.locale()));

  protected readonly eatStep = computed(() => getDirectEatStep(this.entry().eatUnit));

  protected readonly eatDecreaseDisabled = computed(() => this.entry().eatPortions <= this.eatStep());

  protected readonly availableUnits = computed(() => {
    const recipe = this.recipe();
    return recipe ? eatUnitOptions(recipe.unitConversions) : [];
  });

  /**
   * Cook Portions display preserving the recipe's yield metadata at `baseServings`
   * (e.g. `1 tray (8 pcs)` or `2 bowls (2 pcs)`); stepped counts fall back to the
   * formatted portion count + unit with the optional `(N pcs)` total.
   */
  protected readonly cookDisplay = computed(() => {
    const entry = this.entry();
    const recipe = this.recipe();
    const value = this.fmt()(entry.cookPortions);
    return recipe ? this.#formatCookDisplay(entry.cookPortions, value, recipe) : value;
  });

  protected readonly eatDisplay = computed(() => {
    const entry = this.entry();
    const value = this.fmt()(entry.eatPortions);
    if (!this.recipe()) return value;
    return `${value} ${this.#transloco.translate(eatUnitLabelKey(entry.eatUnit))}`;
  });

  readonly #store = inject(MealPlanStore);
  readonly #router = inject(Router);
  readonly #audioCue = inject(AudioCueService);
  readonly #transloco = inject(TranslocoService);
  readonly #swapAndSuggest = inject(SwapAndSuggestDialogService);

  decreaseCookPortions(): void {
    this.#store.stepCookPortions(this.entry().id, -1);
  }

  increaseCookPortions(): void {
    this.#store.stepCookPortions(this.entry().id, 1);
  }

  decreaseEatPortions(): void {
    this.#store.stepEatPortions(this.entry().id, -1);
  }

  increaseEatPortions(): void {
    this.#store.stepEatPortions(this.entry().id, 1);
  }

  onUnitChange(value: string | number): void {
    const parsed = EatUnitSchema.safeParse(String(value));
    if (!parsed.success) return;
    const entry = this.entry();
    const recipe = this.recipe();
    if (!recipe || parsed.data === entry.eatUnit) return;
    // A null conversion keeps the current amount (the select only offers defined conversions).
    const converted = convertEatAmount(entry.eatPortions, entry.eatUnit, parsed.data, recipe.unitConversions);
    this.#store.setEatUnit(entry.id, parsed.data, converted ?? entry.eatPortions);
  }

  toggleEatingOut(): void {
    this.#store.toggleEatingOut(this.entry().id, !this.entry().eatingOut);
  }

  removeEntry(): void {
    this.#store.removeEntry(this.entry().id);
  }

  /** Launches Cooking Mode with the existing launch-state contract (`history.state`). */
  startCooking(): void {
    const entry = this.entry();
    const recipe = this.recipe();
    if (!recipe || entry.recipeId === null || entry.eatingOut) return;
    // Unlock the timer chime inside this user gesture (browser autoplay policy).
    this.#audioCue.unlock();
    void this.#router.navigate([`/${CookingPaths.ROOT}`, recipe.id], {
      state: {
        cookPortions: entry.cookPortions,
        returnTo: `/${MealPlanPaths.ROOT}?date=${this.planDate()}`,
      },
    });
  }

  protected openSwapDialog(): void {
    const entry = this.entry();
    this.#swapAndSuggest.openSwap(this.planDate(), entry.id, entry.slot);
  }

  #formatCookDisplay(cookPortions: number, formattedCount: string, recipe: RecipeResponse): string {
    const pieces = recipe.unitConversions.piecesPerPortion;
    const piecesSuffix =
      typeof pieces === 'number' && pieces > 0
        ? ` (${this.fmt()(cookPortions * pieces)} ${this.#transloco.translate(eatUnitLabelKey('piece'))})`
        : '';
    const yieldLabel = recipe.unitConversions.yieldLabel?.trim();
    if (yieldLabel && cookPortions === recipe.baseServings) {
      return yieldLabel.includes('(') ? yieldLabel : `${yieldLabel}${piecesSuffix}`;
    }
    const unit = this.#transloco.translate('MEAL_PLAN.COOK_PORTIONS_UNIT');
    return `${formattedCount} ${unit}${piecesSuffix}`;
  }
}
