import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { MealPlanEntryResponse, MealSlot, RecipeResponse } from '@kajet/shared-contracts';
import { injectActiveLocale, MEAL_SLOT_OPTIONS } from '@shared/components';
import { ZenAlert } from '@ui/alert';
import { ZenBadge } from '@ui/badge';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { HistoryIcon, RepeatIcon, SparklesIcon, ZapIcon } from '@ui/icon/icons';
import { ZenToastService } from '@ui/toast';
import { firstValueFrom } from 'rxjs';

import { AuthStore } from '@/core/auth';
import { RecipesApiService } from '@/features/recipes';

import { DayStrip, type DayStripDay } from './components/day-strip/day-strip';
import { MealSlotSection } from './components/meal-slot-section/meal-slot-section';
import { WeekNavigator } from './components/week-navigator/week-navigator';
import {
  isoWeekStartString,
  isValidDateString,
  parseLocalDateString,
  shiftWeek,
  todayLocalString,
  weekDateStrings,
} from './models/meal-plan-date';
import { formatDayOfMonth, formatFullDayHeading, formatWeekdayShort, formatWeekRange } from './models/meal-plan-format';
import { AddMealToSlotDialogService } from './services/add-meal-to-slot-dialog.service';
import { MealPlansApiService } from './services/meal-plans-api.service';
import { RepeatDayDialogService } from './services/repeat-day-dialog.service';
import { SuggestDayDialogService } from './services/suggest-day-dialog.service';
import { MealPlanStore } from './store/meal-plan.store';
interface SlotSection {
  readonly slot: MealSlot;
  readonly entries: readonly MealPlanEntryResponse[];
}

/**
 * `/meal-plan` day view (Slice 4A): ISO-week navigation, a 7-day strip, the four Meal Slot
 * sections of the selected day, and Repeat-this-day. `?date=YYYY-MM-DD` is the single source
 * of the selected day and falls back to local Today.
 */
@Component({
  selector: 'app-meal-plan',
  imports: [TranslocoPipe, ZenAlert, ZenBadge, ZenButton, ZenIcon, WeekNavigator, DayStrip, MealSlotSection],
  templateUrl: './meal-plan.html',
  styleUrl: './meal-plan.scss',
})
export default class MealPlanView {
  readonly store = inject(MealPlanStore);
  readonly isMacroMode = computed(() => this.#authStore.isMacroMode());

  /** `?date=` when it is a valid local `YYYY-MM-DD`, otherwise local Today. */
  readonly selectedDate = computed(() => {
    const param = this.#queryParams().get('date');
    return isValidDateString(param) ? param : todayLocalString();
  });

  protected readonly repeatIcon = RepeatIcon;
  protected readonly historyIcon = HistoryIcon;
  protected readonly sparklesIcon = SparklesIcon;
  protected readonly zapIcon = ZapIcon;

  protected readonly weekStart = computed(() => isoWeekStartString(this.selectedDate()));

  protected readonly today = computed(() => todayLocalString());

  /** Past ISO weeks stay editable but carry the History badge (prototype "Historia" pill). */
  protected readonly isPastWeek = computed(() => this.weekStart() < isoWeekStartString(this.today()));

  protected readonly showTodayButton = computed(() => this.selectedDate() !== this.today());

  protected readonly canRepeatDay = computed(
    () => this.isPastWeek() && this.store.dayEntries(this.selectedDate()).length > 0
  );

  protected readonly weekLabel = computed(() => formatWeekRange(this.weekStart(), this.locale()));

  protected readonly dayHeading = computed(() => {
    const date = parseLocalDateString(this.selectedDate());
    return date ? formatFullDayHeading(date, this.locale()) : '';
  });

  protected readonly dayStripDays = computed<readonly DayStripDay[]>(() =>
    this.#buildDayStripDays(
      this.weekStart(),
      this.selectedDate(),
      this.today(),
      this.locale(),
      // Simple Mode counts recipe/compound meals only; Quick Kcal rows stay hidden.
      dateString =>
        this.store.dayEntries(dateString).filter(entry => this.isMacroMode() || entry.entryKind !== 'quick').length
    )
  );

  protected readonly slotSections = computed<readonly SlotSection[]>(() => {
    const day = this.store.dayEntries(this.selectedDate());
    return MEAL_SLOT_OPTIONS.map(option => ({
      slot: option.id,
      entries: day.filter(entry => entry.slot === option.id),
    }));
  });

  protected readonly recipesById = signal<Readonly<Record<string, RecipeResponse>>>({});

  protected readonly locale = injectActiveLocale();

  readonly #authStore = inject(AuthStore);
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  readonly #queryParams = toSignal(this.#route.queryParamMap, {
    initialValue: this.#route.snapshot.queryParamMap,
  });
  readonly #recipesApi = inject(RecipesApiService);
  readonly #mealPlansApi = inject(MealPlansApiService);
  readonly #addMealDialog = inject(AddMealToSlotDialogService);
  readonly #repeatDayDialog = inject(RepeatDayDialogService);
  readonly #suggestDayDialog = inject(SuggestDayDialogService);
  readonly #toast = inject(ZenToastService);
  readonly #transloco = inject(TranslocoService);

  constructor() {
    effect(() => {
      this.store.loadWeek(this.weekStart());
    });
    // Keep the store's selected day in sync for the docked MacroFooter.
    effect(() => {
      this.store.setSelectedDate(this.selectedDate());
    });
    this.#recipesApi.list({}).subscribe({
      next: recipes => {
        const byId: Record<string, RecipeResponse> = {};
        for (const recipe of recipes) byId[recipe.id] = recipe;
        this.recipesById.set(byId);
      },
      error: () => undefined,
    });
  }

  protected selectDate(date: string): void {
    void this.#router.navigate([], { queryParams: { date }, replaceUrl: true });
  }

  protected previousWeek(): void {
    this.selectDate(shiftWeek(this.weekStart(), -1));
  }

  protected nextWeek(): void {
    this.selectDate(shiftWeek(this.weekStart(), 1));
  }

  protected goToToday(): void {
    this.selectDate(todayLocalString());
  }

  protected retryLoad(): void {
    this.store.loadWeek(this.weekStart());
  }

  protected openAddMealDialog(slot: SlotSection['slot']): void {
    this.#addMealDialog.open(this.selectedDate(), slot);
  }

  /** Day-header Suggest Day shortcut: previews a whole suggested day for the selected date. */
  protected openSuggestDayDialog(): void {
    this.#suggestDayDialog.open(this.selectedDate());
  }

  /** Day-header Quick Kcal shortcut (Macro Mode only): opens the picker on the Quick tab. */
  protected openQuickKcalDialog(): void {
    this.#addMealDialog.openQuick(this.selectedDate());
  }

  protected async repeatSelectedDay(): Promise<void> {
    const targetDate = todayLocalString();
    const params = { sourceDate: this.selectedDate(), targetDate };
    const targetWeekStart = isoWeekStartString(targetDate);
    let targetHasMeals = this.store.dayEntries(targetDate).length > 0;
    if (this.store.weekStart() !== targetWeekStart) {
      try {
        const targetWeekEntries = await firstValueFrom(this.#mealPlansApi.listWeek(targetWeekStart));
        targetHasMeals = targetWeekEntries.some(entry => entry.planDate === targetDate);
      } catch {
        this.#toast.error(this.#transloco.translate('ERRORS.MEAL_PLAN_LOAD_FAILED'));
        return;
      }
    }
    if (targetHasMeals) {
      const mode = await this.#repeatDayDialog.open().closed;
      if (!mode) return;
      this.store.repeatDay({ ...params, mode });
      return;
    }
    this.store.repeatDay({ ...params, mode: 'append' });
  }

  #buildDayStripDays(
    weekStart: string,
    selected: string,
    today: string,
    locale: string,
    countFor: (date: string) => number
  ): readonly DayStripDay[] {
    return weekDateStrings(weekStart).map(dateString => {
      const date = parseLocalDateString(dateString);
      return {
        date: dateString,
        weekdayLabel: date ? formatWeekdayShort(date, locale) : '',
        dayNumber: date ? formatDayOfMonth(date, locale) : '',
        isSelected: dateString === selected,
        isToday: dateString === today,
        mealCount: countFor(dateString),
      };
    });
  }
}
