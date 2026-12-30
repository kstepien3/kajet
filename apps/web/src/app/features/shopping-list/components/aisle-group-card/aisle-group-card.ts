import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { AISLE_LABEL_KEYS } from '@/features/recipes';
import type { ShoppingListItem, SupermarketAisle } from '@kajet/shared-contracts';

import { ShoppingItemRow } from '../shopping-item-row/shopping-item-row';

/**
 * Warm-paper aisle card of the Shopping List: an uppercase localized aisle header over its
 * rows. Empty aisles never reach this component (the page filters them out).
 */
@Component({
  selector: 'app-aisle-group-card',
  imports: [TranslocoPipe, ShoppingItemRow],
  templateUrl: './aisle-group-card.html',
  styleUrl: './aisle-group-card.scss',
})
export class AisleGroupCard {
  readonly aisle = input.required<SupermarketAisle>();
  readonly items = input.required<readonly ShoppingListItem[]>();

  protected readonly aisleLabelKey = computed(() => AISLE_LABEL_KEYS[this.aisle()]);
}
