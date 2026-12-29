import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

import { AuthStore } from '@/core/auth';
import { EquipmentIcon, MacroPill, MealSlotBadges, MealSlotPicker, RecipePhoto } from '@shared/components';
import { ShortDurationPipe } from '@shared/pipes';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenCard } from '@ui/card';
import { ZenIcon } from '@ui/icon';
import { BookOpenIcon, ClockIcon, LockIcon, PlusIcon, SearchIcon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenPageHeader } from '@ui/page-header';

import { RecipeTagFilter, RecipeTags } from '../../components/recipe-tags';
import { AddRecipeDialogService } from '../../services/add-recipe-dialog.service';
import { RecipesStore } from '../../store/recipes.store';

@Component({
  selector: 'app-recipes-list',
  imports: [
    RouterLink,
    TranslocoPipe,
    ShortDurationPipe,
    ZenPageHeader,
    ZenButton,
    ZenIcon,
    ZenInput,
    ZenAlert,
    ZenCard,
    RecipePhoto,
    MacroPill,
    EquipmentIcon,
    MealSlotBadges,
    MealSlotPicker,
    RecipeTagFilter,
    RecipeTags,
  ],
  templateUrl: './recipes-list.html',
  styleUrl: './recipes-list.scss',
})
export default class RecipesListView {
  readonly store = inject(RecipesStore);
  readonly isMacroMode = computed(() => this.#authStore.isMacroMode());

  protected readonly bookIcon = BookOpenIcon;
  protected readonly clockIcon = ClockIcon;
  protected readonly lockIcon = LockIcon;
  protected readonly plusIcon = PlusIcon;
  protected readonly searchIcon = SearchIcon;

  readonly #authStore = inject(AuthStore);
  readonly #addRecipeDialog = inject(AddRecipeDialogService);

  constructor() {
    this.store.loadRecipes({ ensureAllTags: true });
  }

  openAddRecipeDialog(): void {
    this.#addRecipeDialog.open();
  }

  onSearchChange(value: string | number | null): void {
    this.store.setSearch(value === null ? '' : String(value));
  }
}
