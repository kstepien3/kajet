import { Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { formatDayOfMonth, formatWeekdayShort, parseLocalDateString } from '@/features/meal-plan';
import { SUPERMARKET_AISLES } from '@/features/recipes';
import { DayStrip, type DayStripDay, injectActiveLocale, WeekNavigator } from '@shared/components';
import { ZenAlert } from '@ui/alert';
import { ZenBadge } from '@ui/badge';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { ShareIcon } from '@ui/icon/icons';
import { ZenLoading } from '@ui/loading';

import { AisleGroupCard } from './components/aisle-group-card/aisle-group-card';
import { PantryStaplesAccordion } from './components/pantry-staples-accordion/pantry-staples-accordion';
import { formatDateRange } from './models/shopping-list-format';
import { groupItemsByAisle } from './models/shopping-list-groups';
import { ShareShoppingListDialogService } from './services/share-shopping-list-dialog.service';
import { ShoppingListStore } from './store/shopping-list.store';
import { addDaysToDateString, DEFAULT_WINDOW_DAYS, defaultSelectedDates } from './store/shopping-list.store.selection';

/**
 * Rolling-window Household Shopping List view with date selection, summary counts,
 * and aisle-grouped item cards. Manual items are managed outside the list cards.
 */
@Component({
  selector: 'app-shopping-list',
  imports: [
    TranslocoPipe,
    DayStrip,
    WeekNavigator,
    ZenAlert,
    ZenBadge,
    ZenButton,
    ZenIcon,
    ZenLoading,
    AisleGroupCard,
    PantryStaplesAccordion,
  ],
  templateUrl: './shopping-list.html',
  styleUrl: './shopping-list.scss',
})
export default class ShoppingListView {
  readonly store = inject(ShoppingListStore);

  protected readonly shareIcon = ShareIcon;
  protected readonly shareDialog = inject(ShareShoppingListDialogService);

  protected readonly locale = injectActiveLocale();

  protected readonly aisleGroups = computed(() => groupItemsByAisle(this.store.items(), SUPERMARKET_AISLES));

  protected readonly selectedDates = computed(() => this.store.selectedDates());

  protected readonly daysSelectedChip = computed(() => {
    const selected = [...this.selectedDates()].sort();
    return selected.join(',') !== defaultSelectedDates(this.store.anchorDate()).join(',');
  });

  protected readonly rangeLabel = computed(() => {
    const dates = [...this.selectedDates()].sort();
    const start = dates[0];
    const end = dates[dates.length - 1];
    return start && end ? formatDateRange(start, end, this.locale()) : '';
  });

  protected readonly windowLabel = computed(() =>
    formatDateRange(
      this.store.visibleWindowStart(),
      addDaysToDateString(this.store.visibleWindowStart(), DEFAULT_WINDOW_DAYS - 1),
      this.locale()
    )
  );

  protected readonly disablePrevious = computed(() => this.store.visibleWindowStart() <= this.store.anchorDate());

  protected readonly dayStripDays = computed<readonly DayStripDay[]>(() =>
    Array.from({ length: DEFAULT_WINDOW_DAYS }, (_unused, index) => {
      const date = addDaysToDateString(this.store.visibleWindowStart(), index);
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
    this.store.ensureLoaded();
  }

  protected previousWeek(): void {
    this.store.shiftWindow(-1);
  }

  protected nextWeek(): void {
    this.store.shiftWindow(1);
  }

  protected retryLoad(): void {
    this.store.hydrate();
  }

  protected openShareDialog(): void {
    this.shareDialog.open(this.store.items());
  }
}
