import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { UnitConversionTable } from '@kajet/nutrition-engine';
import { convertEatAmount, formatConvertedEatAmount, getDirectEatStep } from '@kajet/nutrition-engine';
import type { EatUnit, MealPlanEntryResponse, RecipeResponse } from '@kajet/shared-contracts';
import { EatUnitSchema } from '@kajet/shared-contracts';
import { MacroPill, RecipePhoto } from '@shared/components';
import { ZenBadge } from '@ui/badge';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { ChefHatIcon, ClockIcon, MinusIcon, PlusIcon, Trash2Icon } from '@ui/icon/icons';
import { ZenSelect } from '@ui/select';

import { AudioCueService, CookingPaths } from '@/features/cooking';

import { MealPlanPaths } from '../../meal-plan.paths';
import { createMeasureFormatter } from '../../models/meal-plan-format';
import { MealPlanStore } from '../../store/meal-plan.store';
import { MealMoreMenu } from '../meal-more-menu/meal-more-menu';

interface EatUnitOption {
  readonly id: EatUnit;
  readonly labelKey: string;
}

/**
 * Dual-Portion recipe card for one Meal Plan Entry: Cook Portions stepper (both modes),
 * Eat Portions stepper + unit select (Macro Mode only), personal macros, Cooking Mode
 * launch, and the More menu (Eating Out / Remove). `recipe === null` marks a deleted-recipe
 * history row: a read-only card showing `customLabel` with Remove only.
 */
@Component({
  selector: 'app-meal-card',
  imports: [TranslocoPipe, ZenBadge, ZenButton, ZenIcon, ZenSelect, MacroPill, RecipePhoto, MealMoreMenu],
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
  protected readonly minusIcon = MinusIcon;
  protected readonly plusIcon = PlusIcon;
  protected readonly trashIcon = Trash2Icon;

  protected readonly locale = computed(() => {
    void this.#transloco.activeLang();
    return this.#transloco.getActiveLang();
  });

  protected readonly fmt = computed(() => createMeasureFormatter(this.locale()));

  protected readonly eatStep = computed(() => getDirectEatStep(this.entry().eatUnit));

  protected readonly eatDecreaseDisabled = computed(() => this.entry().eatPortions <= this.eatStep());

  protected readonly availableUnits = computed(() => this.#buildEatUnitOptions(this.recipe()));

  /**
   * Cook Portions display preserving the recipe's yield metadata: the `yieldLabel` acts as
   * the unit noun when present, and `piecesPerPortion` appends a `(N pcs)` total.
   */
  protected readonly cookDisplay = computed(() => {
    const entry = this.entry();
    const value = this.fmt()(entry.cookPortions);
    const recipe = this.recipe();
    if (!recipe) return value;
    const noun = this.#cookNoun(recipe);
    const pieces = recipe.unitConversions.piecesPerPortion;
    const piecesSuffix =
      typeof pieces === 'number' && pieces > 0
        ? ` (${this.fmt()(entry.cookPortions * pieces)} ${this.#transloco.translate('RECIPES.UNIT_PIECE')})`
        : '';
    return `${value} ${noun}${piecesSuffix}`;
  });

  protected readonly eatDisplay = computed(() => {
    const entry = this.entry();
    const recipe = this.recipe();
    if (!recipe) return this.fmt()(entry.eatPortions);
    return formatConvertedEatAmount(entry.eatPortions, entry.eatUnit, recipe.unitConversions, {
      portion: this.#transloco.translate('RECIPES.UNIT_PORTION'),
      piece: this.#transloco.translate('RECIPES.UNIT_PIECE'),
      g: this.#transloco.translate('RECIPES.UNIT_G'),
      ml: this.#transloco.translate('RECIPES.UNIT_ML'),
    });
  });

  readonly #store = inject(MealPlanStore);
  readonly #router = inject(Router);
  readonly #audioCue = inject(AudioCueService);
  readonly #transloco = inject(TranslocoService);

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

  #hasPieceConversion(conv: UnitConversionTable): boolean {
    if (conv.piecesPerPortion !== undefined && conv.piecesPerPortion > 0) return true;
    return (
      conv.gramsPerPiece !== undefined &&
      conv.gramsPerPiece > 0 &&
      conv.gramsPerPortion !== undefined &&
      conv.gramsPerPortion > 0
    );
  }

  /** Eat units a recipe actually defines conversions for (mirrors the recipe-detail pattern). */
  #buildEatUnitOptions(recipe: RecipeResponse | null): readonly EatUnitOption[] {
    if (!recipe) return [];
    const conv = recipe.unitConversions;
    const options: EatUnitOption[] = [{ id: 'portion', labelKey: marker('RECIPES.UNIT_PORTION') }];
    if (this.#hasPieceConversion(conv)) options.push({ id: 'piece', labelKey: marker('RECIPES.UNIT_PIECE') });
    if (conv.gramsPerPortion !== undefined && conv.gramsPerPortion > 0) {
      options.push({ id: 'g', labelKey: marker('RECIPES.UNIT_G') });
    }
    if (conv.mlPerPortion !== undefined && conv.mlPerPortion > 0) {
      options.push({ id: 'ml', labelKey: marker('RECIPES.UNIT_ML') });
    }
    return options;
  }

  #cookNoun(recipe: RecipeResponse): string {
    const yieldLabel = recipe.unitConversions.yieldLabel?.trim();
    if (yieldLabel) return yieldLabel;
    return this.#transloco.translate('MEAL_PLAN.COOK_PORTIONS_UNIT');
  }
}
