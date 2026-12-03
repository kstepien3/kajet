import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PlaceholderPage } from '@shared/components/placeholder-page';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { BookOpenIcon, PlusIcon } from '@ui/icon/icons';

import { AddRecipeDialogService } from './services/add-recipe-dialog.service';

@Component({
  selector: 'app-recipes',
  imports: [TranslocoPipe, PlaceholderPage, ZenButton, ZenIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-placeholder-page
      accent="sage"
      [cardBody]="'PLACEHOLDERS.RECIPES_CARD_BODY' | transloco"
      [cardTitle]="'PLACEHOLDERS.RECIPES_CARD_TITLE' | transloco"
      [icon]="bookIcon"
      [subtitle]="'PLACEHOLDERS.RECIPES_SUBTITLE' | transloco"
      [title]="'NAV.RECIPES' | transloco"
    >
      <button
        actions
        color="primary"
        data-testid="recipes-add-recipe-button"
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
export default class RecipesView {
  readonly #addRecipeDialog = inject(AddRecipeDialogService);
  protected readonly bookIcon = BookOpenIcon;
  protected readonly plusIcon = PlusIcon;

  openAddRecipeDialog(): void {
    this.#addRecipeDialog.open();
  }
}
