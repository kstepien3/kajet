import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { MealSlot } from '@kajet/shared-contracts';
import { ZenIcon } from '@ui/icon';

import { MEAL_SLOT_META } from '../../models/meal-slot.meta';

@Component({
  selector: 'app-meal-slot-badge',
  imports: [TranslocoPipe, ZenIcon],
  template: `
    @if (meta(); as info) {
      <span class="meal-slot-badge" data-testid="meal-slot-badge" [attr.data-size]="size()" [attr.data-slot]="info.id">
        <zen-icon [icon]="info.icon" [size]="size() === 'md' ? 14 : 12" />
        <span>{{ info.labelKey | transloco }}</span>
      </span>
    }
  `,
  styleUrl: './meal-slot-badge.scss',
})
export class MealSlotBadge {
  readonly slot = input<MealSlot | null>(null);
  readonly size = input<'sm' | 'md'>('sm');

  protected readonly meta = computed(() => {
    const mealSlot = this.slot();
    return mealSlot ? MEAL_SLOT_META[mealSlot] : null;
  });
}
