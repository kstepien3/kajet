import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import type { RecipeResponse } from '@kajet/shared-contracts';
import { MealSlotSchema } from '@kajet/shared-contracts';
import { RecipePhoto } from '@shared/components';
import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_DATA, ZEN_DIALOG_REF, type ZenDialogRef } from '@ui/dialog';
import { ZenIcon } from '@ui/icon';
import { ClockIcon, SearchIcon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenSegmented, ZenSegmentedItem } from '@ui/segmented';

import { RecipesApiService } from '@/features/recipes';

import { MealPlanStore } from '../../store/meal-plan.store';
import type { AddMealToSlotData } from './add-meal-to-slot-dialog.types';

/**
 * Recipe picker for one Meal Slot of one day (Slice 4A scope: Recipes tab only —
 * Compound Meal and Quick Kcal tabs arrive in Slice 4B/4C).
 */
@Component({
  selector: 'app-add-meal-to-slot-dialog',
  imports: [TranslocoPipe, RecipePhoto, ZenButton, ZenIcon, ZenInput, ZenSegmented, ZenSegmentedItem],
  templateUrl: './add-meal-to-slot-dialog.html',
  styleUrl: './add-meal-to-slot-dialog.scss',
})
export class AddMealToSlotDialog {
  protected readonly data = this.#readDialogData();

  protected readonly search = signal('');
  protected readonly recipes = signal<readonly RecipeResponse[]>([]);
  protected readonly isLoading = signal(true);

  protected readonly searchIcon = SearchIcon;
  protected readonly clockIcon = ClockIcon;

  protected readonly filteredRecipes = computed(() => {
    const query = this.search().trim().toLowerCase();
    if (!query) return this.recipes();
    return this.recipes().filter(recipe => recipe.title.toLowerCase().includes(query));
  });

  readonly #dialogRef = inject<ZenDialogRef<void>>(ZEN_DIALOG_REF);
  readonly #recipesApi = inject(RecipesApiService);
  readonly #mealPlanStore = inject(MealPlanStore);

  constructor() {
    this.#recipesApi
      .list({})
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: recipes => {
          this.recipes.set(recipes);
          this.isLoading.set(false);
        },
        error: () => this.isLoading.set(false),
      });
  }

  onSearchChange(value: string | number | null): void {
    this.search.set(typeof value === 'string' ? value : '');
  }

  pickRecipe(recipe: RecipeResponse): void {
    const { planDate, slot } = this.data;
    this.#mealPlanStore.addRecipeMeal({
      planDate,
      slot,
      recipe,
      onSuccess: () => this.#dialogRef.close(),
    });
  }

  close(): void {
    this.#dialogRef.close();
  }

  #readDialogData(): AddMealToSlotData {
    const raw = inject(ZEN_DIALOG_DATA);
    if (
      raw &&
      typeof raw === 'object' &&
      'planDate' in raw &&
      typeof raw.planDate === 'string' &&
      'slot' in raw &&
      typeof raw.slot === 'string'
    ) {
      const slot = MealSlotSchema.safeParse(raw.slot);
      if (slot.success) return { planDate: raw.planDate, slot: slot.data };
    }
    return { planDate: '', slot: 'breakfast' };
  }
}
