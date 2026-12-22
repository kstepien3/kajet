import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { MealPlanEntryResponse, MealSlot, RecipeResponse } from '@kajet/shared-contracts';
import { MEAL_SLOT_META } from '@shared/components';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { PlusIcon, SparklesIcon } from '@ui/icon/icons';

import { SwapAndSuggestDialogService } from '../../services/swap-and-suggest-dialog.service';
import { CompoundMealCard } from '../compound-meal-card/compound-meal-card';
import { MealCard } from '../meal-card/meal-card';
import { QuickKcalCard } from '../quick-kcal-card/quick-kcal-card';

interface SlotEntryRow {
  readonly entry: MealPlanEntryResponse;
  /** The entry's recipe; `null` for deleted-recipe rows (read-only card). */
  readonly recipe: RecipeResponse | null;
}

/** One Meal Slot of the selected day: header, its Meal Plan Entries, and an Add Meal action. */
@Component({
  selector: 'app-meal-slot-section',
  imports: [TranslocoPipe, ZenButton, ZenIcon, MealCard, CompoundMealCard, QuickKcalCard],
  templateUrl: './meal-slot-section.html',
  styleUrl: './meal-slot-section.scss',
})
export class MealSlotSection {
  readonly slot = input.required<MealSlot>();
  readonly planDate = input.required<string>();
  readonly entries = input.required<readonly MealPlanEntryResponse[]>();
  /** Recipe lookup by id; entries whose `recipeId` is missing render read-only. */
  readonly recipesById = input<Readonly<Record<string, RecipeResponse>>>({});
  readonly isMacroMode = input(false);

  readonly addMeal = output<MealSlot>();

  protected readonly plusIcon = PlusIcon;
  protected readonly sparklesIcon = SparklesIcon;

  protected readonly slotMeta = computed(() => MEAL_SLOT_META[this.slot()]);

  /** Prototype language: the empty-slot message names the slot in lowercase parentheses. */
  protected readonly slotNameLower = computed(() =>
    this.#transloco.translate(MEAL_SLOT_META[this.slot()].labelKey).toLowerCase()
  );

  protected readonly rows = computed<readonly SlotEntryRow[]>(() =>
    this.entries()
      // Simple Mode hides Quick Kcal rows entirely (Parents Test).
      .filter(entry => this.isMacroMode() || entry.entryKind !== 'quick')
      .map(entry => ({
        entry,
        recipe: entry.recipeId === null ? null : (this.recipesById()[entry.recipeId] ?? null),
      }))
  );

  readonly #transloco = inject(TranslocoService);
  readonly #swapAndSuggest = inject(SwapAndSuggestDialogService);

  /** Slice 5B slot suggestion (issue #73): available in both Simple Mode and Macro Mode. */
  protected suggestSlot(): void {
    this.#swapAndSuggest.openSlotSuggestions(this.planDate(), this.slot());
  }
}
