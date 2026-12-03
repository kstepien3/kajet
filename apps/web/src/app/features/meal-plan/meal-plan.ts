import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PlaceholderPage } from '@shared/components/placeholder-page';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { CalendarDaysIcon, PlusIcon } from '@ui/icon/icons';

import { AddRecipeDialogService } from '@/features/recipes';

@Component({
  selector: 'app-meal-plan',
  imports: [TranslocoPipe, PlaceholderPage, ZenButton, ZenIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-placeholder-page
      [cardBody]="'PLACEHOLDERS.MEAL_PLAN_CARD_BODY' | transloco"
      [cardTitle]="'PLACEHOLDERS.MEAL_PLAN_CARD_TITLE' | transloco"
      [icon]="calendarIcon"
      [subtitle]="'PLACEHOLDERS.MEAL_PLAN_SUBTITLE' | transloco"
      [title]="'NAV.MEAL_PLAN' | transloco"
    >
      <button
        actions
        color="primary"
        data-testid="meal-plan-add-recipe-button"
        type="button"
        variant="solid"
        zen-button
        (click)="openAddRecipeDialog()"
      >
        <zen-icon [icon]="plusIcon" [size]="18" />
        <span>{{ 'NAV.ADD_RECIPE' | transloco }}</span>
      </button>
    </app-placeholder-page>
  `,
})
export default class MealPlanView {
  readonly #addRecipeDialog = inject(AddRecipeDialogService);
  protected readonly calendarIcon = CalendarDaysIcon;
  protected readonly plusIcon = PlusIcon;

  openAddRecipeDialog(): void {
    this.#addRecipeDialog.open();
  }
}
