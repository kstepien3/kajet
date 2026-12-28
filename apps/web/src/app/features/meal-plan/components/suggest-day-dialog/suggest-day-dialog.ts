import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { MacroProfile, SuggestDayMode, SuggestDayResponse, SuggestedDayPick } from '@kajet/shared-contracts';
import {
  createMeasureFormatter,
  injectActiveLocale,
  MEAL_SLOT_META,
  MEAL_SLOT_OPTIONS,
  RecipePhoto,
} from '@shared/components';
import { ShortDurationPipe } from '@shared/pipes';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZEN_DIALOG_REF, type ZenDialogRef } from '@ui/dialog';
import { ZenIcon } from '@ui/icon';
import { ClockIcon, RefreshCwIcon } from '@ui/icon/icons';
import { ZenLoading } from '@ui/loading';
import { ZenSegmented, ZenSegmentedItem } from '@ui/segmented';

import { AuthStore } from '@/core/auth';

import { MealPlansApiService } from '../../services/meal-plans-api.service';
import { MealPlanStore } from '../../store/meal-plan.store';
import type { SuggestDayRowModel } from './suggest-day-dialog.types';

@Component({
  selector: 'app-suggest-day-dialog',
  imports: [
    TranslocoPipe,
    ShortDurationPipe,
    RecipePhoto,
    ZenAlert,
    ZenButton,
    ZenIcon,
    ZenLoading,
    ZenSegmented,
    ZenSegmentedItem,
  ],
  templateUrl: './suggest-day-dialog.html',
  styleUrl: './suggest-day-dialog.scss',
})
export class SuggestDayDialog {
  readonly planDate = input.required<string>();

  protected readonly mode = signal<SuggestDayMode>('replace');
  protected readonly seed = signal(0);
  protected readonly isLoading = signal(true);
  protected readonly isApplying = signal(false);
  protected readonly response = signal<SuggestDayResponse | null>(null);
  protected readonly fetchFailed = signal(false);

  protected readonly isMacroMode = computed(() => this.#authStore.isMacroMode());
  protected readonly shuffleIcon = RefreshCwIcon;
  protected readonly clockIcon = ClockIcon;
  protected readonly locale = injectActiveLocale();
  protected readonly fmt = computed(() => createMeasureFormatter(this.locale()));

  protected readonly picks = computed(() => this.response()?.picks ?? []);
  protected readonly occupiedSlots = computed(() => this.response()?.occupiedSlots ?? []);
  protected readonly modeToggleVisible = computed(() => this.occupiedSlots().length > 0);
  // A refresh (Shuffle, mode switch) keeps the stale picks mounted under the overlay instead of
  // collapsing the list to the loading paragraph, so the dialog height never jumps.
  protected readonly isInitialLoading = computed(() => this.isLoading() && this.response() === null);
  protected readonly isRefreshing = computed(() => this.isLoading() && this.response() !== null);
  protected readonly allSlotsFilled = computed(() => this.occupiedSlots().length >= MEAL_SLOT_OPTIONS.length);
  protected readonly allFilledNoteVisible = computed(() => this.mode() === 'fill_empty' && this.allSlotsFilled());
  protected readonly canApply = computed(
    () => this.picks().length > 0 && !this.allFilledNoteVisible() && !this.isLoading() && !this.isApplying()
  );
  // Shuffle stays enabled after a fetch failure so it doubles as the retry affordance.
  protected readonly canShuffle = computed(
    () =>
      !this.isLoading() &&
      !this.isApplying() &&
      !this.allFilledNoteVisible() &&
      (this.fetchFailed() || this.picks().length > 0)
  );
  protected readonly applyLabelKey = computed(() =>
    this.mode() === 'fill_empty' ? this.#messageKeys.applyFill : this.#messageKeys.applyFull
  );

  protected readonly rows = computed<readonly SuggestDayRowModel[]>(() =>
    this.picks().map(pick => this.#rowModel(pick))
  );

  protected readonly totalsText = computed(() => {
    const totals = this.response()?.totals;
    if (!totals || !this.isMacroMode()) return '';
    return this.#formatMacros(totals, this.#messageKeys.totalsValue);
  });

  /**
   * Totals-banner goal line; the suggestion response's kcal goal wins over the profile goal once
   * a response arrives, so the copy matches the goal the picks were tailored to. Profile macro
   * goals join only when all three are set, otherwise the line shows the kcal goal alone.
   */
  protected readonly totalsGoalText = computed<string | null>(() => {
    if (!this.isMacroMode()) return null;
    const kcalGoal = this.#kcalGoal();
    if (kcalGoal === null) return null;
    const kcal = this.fmt()(kcalGoal);
    const macros = this.#macroGoals();
    if (macros === null) return this.#transloco.translate(this.#messageKeys.totalsGoalKcal, { kcal });
    return this.#transloco.translate(this.#messageKeys.totalsGoal, {
      kcal,
      protein: this.fmt()(macros.protein),
      fat: this.fmt()(macros.fat),
      carbs: this.fmt()(macros.carbs),
    });
  });

  readonly #dialogRef = inject<ZenDialogRef<void>>(ZEN_DIALOG_REF);
  readonly #mealPlanStore = inject(MealPlanStore);
  readonly #mealPlansApi = inject(MealPlansApiService);
  readonly #authStore = inject(AuthStore);
  readonly #transloco = inject(TranslocoService);

  // `marker` keeps keys visible to the i18n key manager.
  readonly #messageKeys = {
    applyFill: marker('MEAL_PLAN.SUGGEST_DAY_APPLY_FILL'),
    applyFull: marker('MEAL_PLAN.SUGGEST_DAY_APPLY_FULL'),
    pickMacros: marker('MEAL_PLAN.SUGGEST_DAY_PICK_MACROS'),
    totalsGoal: marker('MEAL_PLAN.SUGGEST_DAY_TOTALS_GOAL'),
    totalsGoalKcal: marker('MEAL_PLAN.SUGGEST_DAY_TOTALS_GOAL_KCAL'),
    totalsValue: marker('MEAL_PLAN.SUGGEST_DAY_TOTALS_VALUE'),
  } as const;

  constructor() {
    // Inputs land via `options.inputs` after construction, and lifecycle hooks are lint-banned.
    effect(() => this.#fetchSuggestions());
  }

  protected setMode(mode: SuggestDayMode): void {
    if (this.mode() === mode) return;
    this.mode.set(mode);
  }

  protected shuffle(): void {
    this.seed.update(current => current + 1);
  }

  protected apply(): void {
    if (!this.canApply()) return;
    const response = this.response();
    if (!response) return;
    this.isApplying.set(true);
    this.#mealPlanStore.applySuggestedDay({
      planDate: this.planDate(),
      mode: this.mode(),
      picks: response.picks.map(pick => ({ slot: pick.slot, recipeId: pick.recipeId })),
      onSuccess: () => {
        this.isApplying.set(false);
        this.#dialogRef.close();
      },
      onError: () => this.isApplying.set(false),
    });
  }

  #kcalGoal(): number | null {
    const response = this.response();
    return response !== null ? response.dailyKcalGoal : (this.#authStore.user()?.dailyKcalGoal ?? null);
  }

  /** Profile macro goals as a group; null when any of the three is unset. */
  #macroGoals(): { protein: number; fat: number; carbs: number } | null {
    const user = this.#authStore.user();
    const protein = user?.dailyProteinGoal ?? null;
    const fat = user?.dailyFatGoal ?? null;
    const carbs = user?.dailyCarbsGoal ?? null;
    return protein === null || fat === null || carbs === null ? null : { protein, fat, carbs };
  }

  #fetchSuggestions(): void {
    const mode = this.mode();
    const seed = this.seed();
    const date = this.planDate();
    this.isLoading.set(true);
    this.fetchFailed.set(false);
    this.#mealPlansApi.suggestDay({ planDate: date, mode, seed }).subscribe({
      next: response => {
        if (this.mode() !== mode || this.seed() !== seed) return; // a newer mode or Shuffle superseded this response
        this.response.set(response);
        this.isLoading.set(false);
      },
      error: () => {
        if (this.mode() !== mode || this.seed() !== seed) return;
        this.response.set(null);
        this.fetchFailed.set(true);
        this.isLoading.set(false);
      },
    });
  }

  #rowModel(pick: SuggestedDayPick): SuggestDayRowModel {
    const macros = this.isMacroMode() ? pick.macros : null;
    return {
      slot: pick.slot,
      slotLabel: this.#transloco.translate(MEAL_SLOT_META[pick.slot].labelKey),
      imageUrl: pick.imageUrl,
      title: pick.title,
      timeMinutes: pick.totalTimeMinutes,
      macroText: macros !== null ? this.#formatMacros(macros, this.#messageKeys.pickMacros) : null,
      macrosUnavailable: this.isMacroMode() && pick.macros === null,
    };
  }

  #formatMacros(macros: MacroProfile, key: string): string {
    return this.#transloco.translate(key, {
      kcal: this.fmt()(macros.kcal),
      protein: this.fmt()(macros.proteinG),
      carbs: this.fmt()(macros.carbsG),
      fat: this.fmt()(macros.fatG),
    });
  }
}
