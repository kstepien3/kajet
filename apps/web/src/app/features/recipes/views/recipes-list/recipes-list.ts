import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { EquipmentIcon, MacroPill, RecipePhoto } from '@shared/components';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenCard } from '@ui/card';
import { ZenIcon } from '@ui/icon';
import { BookOpenIcon, ClockIcon, LockIcon, PlusIcon, SearchIcon, TagIcon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenPageHeader } from '@ui/page-header';

import { AuthStore } from '@/core/auth';

import { MealSlotBadge } from '../../components/meal-slot-badge/meal-slot-badge';
import { MEAL_SLOT_OPTIONS } from '../../models/meal-slot.meta';
import { AddRecipeDialogService } from '../../services/add-recipe-dialog.service';
import { RecipesStore } from '../../store/recipes.store';

@Component({
  selector: 'app-recipes-list',
  imports: [
    RouterLink,
    TranslocoPipe,
    ZenPageHeader,
    ZenButton,
    ZenIcon,
    ZenInput,
    ZenAlert,
    ZenCard,
    RecipePhoto,
    MacroPill,
    EquipmentIcon,
    MealSlotBadge,
  ],
  templateUrl: './recipes-list.html',
  styleUrl: './recipes-list.scss',
})
export default class RecipesListView {
  readonly store = inject(RecipesStore);
  readonly isMacroMode = computed(() => this.#authStore.isMacroMode());
  readonly slotOptions = MEAL_SLOT_OPTIONS;

  protected readonly bookIcon = BookOpenIcon;
  protected readonly clockIcon = ClockIcon;
  protected readonly lockIcon = LockIcon;
  protected readonly plusIcon = PlusIcon;
  protected readonly searchIcon = SearchIcon;
  protected readonly tagIcon = TagIcon;

  readonly #authStore = inject(AuthStore);
  readonly #addRecipeDialog = inject(AddRecipeDialogService);

  constructor() {
    this.store.loadRecipes();
  }

  openAddRecipeDialog(): void {
    this.#addRecipeDialog.open();
  }

  onSearchChange(value: string | number | null): void {
    this.store.setSearch(value === null ? '' : String(value));
  }

  toggleTag(tag: string): void {
    this.store.setTagFilter(this.store.tag() === tag ? null : tag);
  }
}
