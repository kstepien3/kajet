import { Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { diffInDays, parseLocalDateString } from '@/features/meal-plan/models/meal-plan-date';
import { formatDayOfMonth, formatWeekdayShort } from '@/features/meal-plan/models/meal-plan-format';
import { SUPERMARKET_AISLES } from '@/features/recipes';
import { DayStrip, type DayStripDay, injectActiveLocale, WeekNavigator } from '@shared/components';
import { ZenAlert } from '@ui/alert';
import { ZenBadge } from '@ui/badge';
import { ZenButton } from '@ui/button';

import { AisleGroupCard } from './components/aisle-group-card/aisle-group-card';
import { ManualItemForm } from './components/manual-item-form/manual-item-form';
import type { ManualItemFormModel } from './models/manual-item.form';
import { formatDateRange } from './models/shopping-list-format';
import { groupItemsByAisle } from './models/shopping-list-groups';
import { ShoppingListStore } from './store/shopping-list.store';
import { addDays } from './store/shopping-list.store.window';

/**
 * `/shopping-list`: the rolling-window Household Shopping List — a header with the selected
 * range, planned-meal and to-buy counts, a multi-select day strip, aisle-grouped item cards,
 * and a manual-item add form. The header-actions area is the reserved Share hook (Slice 6.3).
 */
@Component({
  selector: 'app-shopping-list',
  imports: [TranslocoPipe, DayStrip, WeekNavigator, ZenAlert, ZenBadge, ZenButton, AisleGroupCard, ManualItemForm],
  templateUrl: './shopping-list.html',
  styleUrl: './shopping-list.scss',
})
export default class ShoppingListView {
  readonly store = inject(ShoppingListStore);

  protected readonly locale = injectActiveLocale();

  protected readonly aisleGroups = computed(() => groupItemsByAisle(this.store.items(), SUPERMARKET_AISLES));

  protected readonly hasItems = computed(() => this.store.items().length > 0);

  protected readonly selectedDates = computed(() => this.store.selectedDates());

  protected readonly daysSelectedChip = computed(() => this.selectedDates().length !== 7);

  protected readonly rangeLabel = computed(() => {
    const dates = [...this.selectedDates()].sort();
    const start = dates[0];
    const end = dates[dates.length - 1];
    return start && end ? formatDateRange(start, end, this.locale()) : '';
  });

  protected readonly windowLabel = computed(() =>
    formatDateRange(this.store.visibleWindowStart(), addDays(this.store.visibleWindowStart(), 6), this.locale())
  );

  protected readonly disablePrevious = computed(() => this.store.visibleWindowStart() <= this.store.anchorDate());

  protected readonly showToday = computed(() => this.store.visibleWindowStart() !== this.store.anchorDate());

  protected readonly dayStripDays = computed<readonly DayStripDay[]>(() =>
    Array.from({ length: 7 }, (_unused, index) => {
      const date = addDays(this.store.visibleWindowStart(), index);
      const parsed = parseLocalDateString(date);
      return {
        date,
        weekdayLabel: parsed ? formatWeekdayShort(parsed, this.locale()) : '',
        dayNumber: parsed ? formatDayOfMonth(parsed, this.locale()) : '',
        isSelected: this.selectedDates().includes(date),
        isToday: date === this.store.anchorDate(),
        mealCount: this.store.dayMealCounts()[date] ?? 0,
      };
    })
  );

  constructor() {
    this.store.hydrate();
  }

  protected previousWeek(): void {
    this.store.shiftWindow(-1);
  }

  protected nextWeek(): void {
    this.store.shiftWindow(1);
  }

  /** The visible window only ever moves forward from the anchor, so shifting back by whole
   *  weeks lands exactly on `anchorDate`. */
  protected goToToday(): void {
    const days = diffInDays(this.store.anchorDate(), this.store.visibleWindowStart());
    if (days > 0) this.store.shiftWindow(-Math.round(days / 7));
  }

  protected retryLoad(): void {
    this.store.hydrate();
  }

  protected onAddItem(model: ManualItemFormModel): void {
    this.store.createManualItem({
      anchorDate: this.store.anchorDate(),
      ...model,
      onSuccess: () => this.store.refreshSilently(),
    });
  }
}
