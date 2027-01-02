import { Component, computed, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { formatDayOfMonth, formatWeekdayShort, parseLocalDateString } from '@/features/meal-plan';
import { AISLE_LABEL_KEYS, SUPERMARKET_AISLES } from '@/features/recipes';
import { formatShoppingQuantity } from '@kajet/nutrition-engine';
import { DayStrip, type DayStripDay, injectActiveLocale, WeekNavigator } from '@shared/components';
import { ZenAlert } from '@ui/alert';
import { ZenBadge } from '@ui/badge';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { ShareIcon } from '@ui/icon/icons';
import { ZenLoading } from '@ui/loading';
import { ZenToastService } from '@ui/toast';

import { AisleGroupCard } from './components/aisle-group-card/aisle-group-card';
import { buildUnitLabels } from './models/quantity-labels';
import { formatDateRange } from './models/shopping-list-format';
import { groupItemsByAisle } from './models/shopping-list-groups';
import { buildShoppingListShareText } from './models/shopping-list-share';
import { ShoppingListStore } from './store/shopping-list.store';
import { addDaysToDateString, DEFAULT_WINDOW_DAYS, defaultSelectedDates } from './store/shopping-list.store.selection';

/**
 * Rolling-window Household Shopping List view with date selection, summary counts,
 * and aisle-grouped item cards. Manual items are managed outside the list cards.
 */
@Component({
  selector: 'app-shopping-list',
  imports: [TranslocoPipe, DayStrip, WeekNavigator, ZenAlert, ZenBadge, ZenButton, ZenIcon, ZenLoading, AisleGroupCard],
  templateUrl: './shopping-list.html',
  styleUrl: './shopping-list.scss',
})
export default class ShoppingListView {
  readonly store = inject(ShoppingListStore);

  protected readonly locale = injectActiveLocale();

  protected readonly shareIcon = ShareIcon;

  protected readonly aisleGroups = computed(() => groupItemsByAisle(this.store.items(), SUPERMARKET_AISLES));

  protected readonly canShare = computed(() => this.store.items().some(item => !item.checked));

  protected readonly unitLabels = computed(() => {
    this.locale();
    return buildUnitLabels(this.#transloco);
  });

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

  readonly #transloco = inject(TranslocoService);
  readonly #toast = inject(ZenToastService);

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

  /** Shares the to-buy list as plain text: native share where available, clipboard otherwise. */
  protected async shareList(): Promise<void> {
    const title = this.#transloco.translate('SHOPPING_LIST.SHARE_TEXT_TITLE');
    const range = this.rangeLabel();
    const text = buildShoppingListShareText(this.store.items(), SUPERMARKET_AISLES, {
      header: range ? `${title} — ${range}` : title,
      aisleLabel: aisle => this.#transloco.translate(AISLE_LABEL_KEYS[aisle]),
      formatQuantity: (quantity, unit) => formatShoppingQuantity(quantity, unit, this.unitLabels()),
    });
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    if (!navigator.clipboard?.writeText) return;
    await navigator.clipboard.writeText(text);
    this.#toast.success(this.#transloco.translate('SHOPPING_LIST.SHARE_COPIED'));
  }
}
