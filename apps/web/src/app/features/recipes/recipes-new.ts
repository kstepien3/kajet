import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { PlaceholderPage } from '@shared/components/placeholder-page';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { ChefHatIcon, ChevronLeftIcon } from '@ui/icon/icons';

import { RecipesPaths } from './recipes.paths';

@Component({
  selector: 'app-recipes-new',
  imports: [RouterLink, TranslocoPipe, PlaceholderPage, ZenButton, ZenIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-placeholder-page
      [cardBody]="'PLACEHOLDERS.ADD_RECIPE_CARD_BODY' | transloco"
      [cardTitle]="'PLACEHOLDERS.ADD_RECIPE_CARD_TITLE' | transloco"
      [icon]="chefIcon"
      [rootSegment]="'NAV.RECIPES' | transloco"
      [subtitle]="'PLACEHOLDERS.ADD_RECIPE_SUBTITLE' | transloco"
      [title]="'NAV.ADD_RECIPE' | transloco"
    >
      <a actions variant="outline" zen-button [routerLink]="recipesPath">
        <zen-icon [icon]="backIcon" [size]="18" />
        <span>{{ 'NAV.RECIPES' | transloco }}</span>
      </a>
    </app-placeholder-page>
  `,
})
export default class RecipesNewView {
  protected readonly recipesPath = `/${RecipesPaths.ROOT}`;
  protected readonly backIcon = ChevronLeftIcon;
  protected readonly chefIcon = ChefHatIcon;
}
