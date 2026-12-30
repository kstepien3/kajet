import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import type { MealSlot } from '@kajet/shared-contracts';
import { ZenBadge } from '@ui/badge';
import { ZenIcon } from '@ui/icon';

import { MEAL_SLOT_ALL_META, MEAL_SLOT_META } from '../meal-slot.meta';

@Component({
  selector: 'app-meal-slot-badge',
  imports: [TranslocoPipe, ZenBadge, ZenIcon],
  templateUrl: './meal-slot-badge.html',
  styleUrl: './meal-slot-badge.scss',
})
export class MealSlotBadge {
  readonly slot = input<MealSlot | 'all' | null>(null);
  readonly size = input<'sm' | 'md'>('sm');

  protected readonly meta = computed(() => {
    const mealSlot = this.slot();
    if (!mealSlot) return null;
    return mealSlot === 'all' ? MEAL_SLOT_ALL_META : MEAL_SLOT_META[mealSlot];
  });
}
