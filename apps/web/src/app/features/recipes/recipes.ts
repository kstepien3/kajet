import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { PlaceholderPage } from '@shared/components/placeholder-page';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { BookOpenIcon, PlusIcon } from '@ui/icon/icons';

import { RecipesPaths } from './recipes.paths';

@Component({
  selector: 'app-recipes',
  imports: [RouterLink, TranslocoPipe, PlaceholderPage, ZenButton, ZenIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-placeholder-page
      accent="sage"
      [cardBody]="'PLACEHOLDERS.RECIPES_CARD_BODY' | transloco"
      [cardTitle]="'PLACEHOLDERS.RECIPES_CARD_TITLE' | transloco"
      [icon]="bookIcon"
      [rootSegment]="'SITE.NAME' | transloco"
      [subtitle]="'PLACEHOLDERS.RECIPES_SUBTITLE' | transloco"
      [title]="'NAV.RECIPES' | transloco"
    >
      <a actions color="primary" variant="solid" zen-button [routerLink]="addRecipePath">
        <zen-icon [icon]="plusIcon" [size]="18" />
        <span>{{ 'NAV.ADD_RECIPE' | transloco }}</span>
      </a>
    </app-placeholder-page>
  `,
})
export default class RecipesView {
  protected readonly addRecipePath = `/${RecipesPaths.ROOT}/${RecipesPaths.NEW}`;
  protected readonly bookIcon = BookOpenIcon;
  protected readonly plusIcon = PlusIcon;
}
