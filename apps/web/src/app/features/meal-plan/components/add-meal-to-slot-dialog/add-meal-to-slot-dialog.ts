import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import type { MealSlot, RecipeResponse } from '@kajet/shared-contracts';
import { RecipePhoto } from '@shared/components';
import { ShortDurationPipe } from '@shared/pipes';
import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_REF, type ZenDialogRef } from '@ui/dialog';
import { ZenIcon } from '@ui/icon';
import { ClockIcon, PlusIcon, SearchIcon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenSegmented, ZenSegmentedItem } from '@ui/segmented';

import { AuthStore } from '@/core/auth';
import { RecipesApiService } from '@/features/recipes';

import { CompoundMealBuilderDialogService } from '../../services/compound-meal-builder-dialog.service';
import { MealPlanStore } from '../../store/meal-plan.store';
import { QuickKcalSection } from '../quick-kcal-section/quick-kcal-section';

type AddMealTab = 'recipes' | 'compound' | 'quick';

/**
 * Meal picker for one Meal Slot of one day: a Recipes tab (search + pick), a Compound tab
 * that hands off to the Compound Meal builder, and — in Macro Mode only — a Quick Kcal tab
 * (manual kcal entry, saved personal products, one-tap logging).
 */
@Component({
  selector: 'app-add-meal-to-slot-dialog',
  imports: [
    TranslocoPipe,
    ShortDurationPipe,
    RecipePhoto,
    ZenButton,
    ZenIcon,
    ZenInput,
    ZenSegmented,
    ZenSegmentedItem,
    QuickKcalSection,
  ],
  templateUrl: './add-meal-to-slot-dialog.html',
  styleUrl: './add-meal-to-slot-dialog.scss',
})
export class AddMealToSlotDialog {
  readonly planDate = input.required<string>();
  readonly slot = input.required<MealSlot>();
  /** Tab the day-header Quick Kcal shortcut opens the dialog on. */
  readonly initialTab = input<AddMealTab>('recipes');

  protected readonly activeTab = signal<AddMealTab>('recipes');
  protected readonly search = signal('');
  protected readonly recipes = signal<readonly RecipeResponse[]>([]);
  protected readonly isLoading = signal(true);

  /** Macro Mode gate: shows the Quick Kcal tab and the kcal meta on recipe rows (Parents Test). */
  protected readonly isMacroMode = computed(() => this.#authStore.isMacroMode());

  protected readonly segmentedColumns = computed<2 | 3>(() => (this.isMacroMode() ? 3 : 2));

  protected readonly searchIcon = SearchIcon;
  protected readonly clockIcon = ClockIcon;
  protected readonly plusIcon = PlusIcon;

  protected readonly filteredRecipes = computed(() => {
    const query = this.search().trim().toLowerCase();
    if (!query) return this.recipes();
    return this.recipes().filter(recipe => recipe.title.toLowerCase().includes(query));
  });

  readonly #dialogRef = inject<ZenDialogRef<void>>(ZEN_DIALOG_REF);
  readonly #recipesApi = inject(RecipesApiService);
  readonly #mealPlanStore = inject(MealPlanStore);
  readonly #builderDialog = inject(CompoundMealBuilderDialogService);
  readonly #authStore = inject(AuthStore);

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

    /**
     * Inputs land via `options.inputs` after the constructor, so the initial tab is
     * seeded in an effect (lifecycle hooks are banned by lint); it only tracks the input.
     */
    effect(() => {
      const initialTab = this.initialTab();
      if (initialTab === 'quick' && !this.#authStore.isMacroMode()) return;
      this.activeTab.set(initialTab);
    });
  }

  onSearchChange(value: string | number | null): void {
    this.search.set(typeof value === 'string' ? value : '');
  }

  setTab(tab: AddMealTab): void {
    this.activeTab.set(tab);
  }

  /** Hands the slot over to the Compound Meal builder and dismisses this picker. */
  openCompoundBuilder(): void {
    this.#builderDialog.openCreate(this.planDate(), this.slot());
    this.#dialogRef.close();
  }

  pickRecipe(recipe: RecipeResponse): void {
    this.#mealPlanStore.addRecipeMeal({
      planDate: this.planDate(),
      slot: this.slot(),
      recipe,
      onSuccess: () => this.#dialogRef.close(),
    });
  }

  close(): void {
    this.#dialogRef.close();
  }
}
