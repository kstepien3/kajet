import { booleanAttribute, Component, computed, input } from '@angular/core';

import type { MealSlot } from '@kajet/shared-contracts';

import { resolveDisplayMealSlots } from '../meal-slot.meta';
import { MealSlotBadge } from './meal-slot-badge';

@Component({
  selector: 'app-meal-slot-badges',
  imports: [MealSlotBadge],
  template: `
    @for (slot of displaySlots(); track slot) {
      <app-meal-slot-badge [size]="size()" [slot]="slot" />
    }
  `,
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class MealSlotBadges {
  readonly slots = input<readonly MealSlot[]>([]);
  readonly size = input<'sm' | 'md'>('sm');
  readonly collapseAll = input(false, { transform: booleanAttribute });

  protected readonly displaySlots = computed(() =>
    resolveDisplayMealSlots(this.slots(), { collapseAll: this.collapseAll() })
  );
}
