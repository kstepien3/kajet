import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PlaceholderPage } from '@shared/components/placeholder-page';
import { ShoppingBasketIcon } from '@ui/icon/icons';

@Component({
  selector: 'app-shopping-list',
  imports: [TranslocoPipe, PlaceholderPage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-placeholder-page
      accent="sage"
      [cardBody]="'PLACEHOLDERS.SHOPPING_LIST_CARD_BODY' | transloco"
      [cardTitle]="'PLACEHOLDERS.SHOPPING_LIST_CARD_TITLE' | transloco"
      [icon]="basketIcon"
      [rootSegment]="'SITE.NAME' | transloco"
      [subtitle]="'PLACEHOLDERS.SHOPPING_LIST_SUBTITLE' | transloco"
      [title]="'NAV.SHOPPING_LIST' | transloco"
    />
  `,
})
export default class ShoppingListView {
  protected readonly basketIcon = ShoppingBasketIcon;
}
