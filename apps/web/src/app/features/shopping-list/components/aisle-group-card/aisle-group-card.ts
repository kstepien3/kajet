import { Component, computed, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { AISLE_LABEL_KEYS } from '@/features/recipes';
import type { ShoppingListItem, SupermarketAisle } from '@kajet/shared-contracts';
import { ZenIcon } from '@ui/icon';
import { ChevronDownIcon } from '@ui/icon/icons';

import { AISLE_ICONS } from '../../models/aisle-icons';
import { ShoppingItemRow } from '../shopping-item-row/shopping-item-row';

/**
 * Warm-paper aisle card of the Shopping List: an uppercase localized aisle header over its
 * rows. The header doubles as a disclosure toggle so a fully checked aisle can collapse
 * out of the way. Empty aisles never reach this component (the page filters them out).
 */
@Component({
  selector: 'app-aisle-group-card',
  imports: [TranslocoPipe, ZenIcon, ShoppingItemRow],
  templateUrl: './aisle-group-card.html',
  styleUrl: './aisle-group-card.scss',
})
export class AisleGroupCard {
  readonly aisle = input.required<SupermarketAisle>();
  readonly items = input.required<readonly ShoppingListItem[]>();

  protected readonly collapsed = signal(false);
  protected readonly chevronIcon = ChevronDownIcon;

  protected readonly aisleLabelKey = computed(() => AISLE_LABEL_KEYS[this.aisle()]);
  protected readonly aisleIcon = computed(() => AISLE_ICONS[this.aisle()]);
  protected readonly aisleIconColor = computed(() => `var(--aisle-icon-${this.aisle()})`);

  protected toggle(): void {
    this.collapsed.update(value => !value);
  }
}
