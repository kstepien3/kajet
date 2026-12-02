import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { PlaceholderPage } from '@shared/components/placeholder-page';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { CalendarDaysIcon, PlusIcon } from '@ui/icon/icons';

import { RecipesPaths } from '@/features/recipes';

@Component({
  selector: 'app-meal-plan',
  imports: [RouterLink, TranslocoPipe, PlaceholderPage, ZenButton, ZenIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-placeholder-page
      [cardBody]="'PLACEHOLDERS.MEAL_PLAN_CARD_BODY' | transloco"
      [cardTitle]="'PLACEHOLDERS.MEAL_PLAN_CARD_TITLE' | transloco"
      [icon]="calendarIcon"
      [rootSegment]="'SITE.NAME' | transloco"
      [subtitle]="'PLACEHOLDERS.MEAL_PLAN_SUBTITLE' | transloco"
      [title]="'NAV.MEAL_PLAN' | transloco"
    >
      <a actions color="primary" variant="solid" zen-button [routerLink]="addRecipePath">
        <zen-icon [icon]="plusIcon" [size]="18" />
        <span>{{ 'NAV.ADD_RECIPE' | transloco }}</span>
      </a>
    </app-placeholder-page>
  `,
})
export default class MealPlanView {
  protected readonly addRecipePath = `/${RecipesPaths.ROOT}/${RecipesPaths.NEW}`;
  protected readonly calendarIcon = CalendarDaysIcon;
  protected readonly plusIcon = PlusIcon;
}
