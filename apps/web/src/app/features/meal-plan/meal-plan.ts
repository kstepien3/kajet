import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PlaceholderPage } from '@shared/components/placeholder-page';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { CalendarDaysIcon, PlusIcon } from '@ui/icon/icons';

import { AddRecipeDialogService } from '@/features/recipes';

@Component({
  selector: 'app-meal-plan',
  imports: [TranslocoPipe, PlaceholderPage, ZenButton, ZenIcon],
  templateUrl: './meal-plan.html',
})
export default class MealPlanView {
  protected readonly calendarIcon = CalendarDaysIcon;
  protected readonly plusIcon = PlusIcon;

  readonly #addRecipeDialog = inject(AddRecipeDialogService);

  openAddRecipeDialog(): void {
    this.#addRecipeDialog.open();
  }
}
