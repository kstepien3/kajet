import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { calculateDailyMacros } from '@kajet/nutrition-engine';
import type { MealPlanEntryResponse } from '@kajet/shared-contracts';
import { createMeasureFormatter, injectActiveLocale } from '@shared/components';
import { ZenBadge } from '@ui/badge';

import type { MacroFooterBar, MacroFooterGoals } from './macro-footer.types';

/**
 * Compact 1-row 4-bar day-totals footer (Kcal, P, C, F) docked inside the shell's
 * `.shell-dock-slot` on the Meal Plan route in Macro Mode. Renders `val/goal` with
 * `Intl.NumberFormat` and `tabular-nums`; falls back to consumed totals plus a
 * "Set goals" link when daily goals are unset, and notes active meals lacking macros.
 */
@Component({
  selector: 'app-macro-footer',
  imports: [TranslocoPipe, RouterLink, ZenBadge],
  templateUrl: './macro-footer.html',
  styleUrl: './macro-footer.scss',
})
export class MacroFooter {
  readonly entries = input.required<readonly MealPlanEntryResponse[]>();
  readonly goals = input<MacroFooterGoals | null>(null);
  readonly profilePath = input('/profile');

  protected readonly isGoalsUnset = computed(() => {
    const goals = this.goals();
    return !goals || (goals.kcal === null && goals.proteinG === null && goals.carbsG === null && goals.fatG === null);
  });

  protected readonly hasMissingMacros = computed(() =>
    this.entries().some(entry => !entry.eatingOut && entry.computedMacros === null)
  );

  protected readonly bars = computed<readonly MacroFooterBar[]>(() => this.#buildBars());

  protected readonly totals = computed(() =>
    calculateDailyMacros(this.entries().map(entry => ({ macros: entry.computedMacros, eatingOut: entry.eatingOut })))
  );

  protected readonly locale = injectActiveLocale();
  protected readonly fmt = computed(() => createMeasureFormatter(this.locale()));

  readonly #transloco = inject(TranslocoService);

  /** Full bar label keys; `marker` keeps them visible to the i18n key manager (they flow via data). */
  readonly #labelKeys = {
    kcal: marker('MEAL_PLAN.FOOTER_KCAL'),
    protein: marker('MEAL_PLAN.FOOTER_PROTEIN'),
    carbs: marker('MEAL_PLAN.FOOTER_CARBS'),
    fat: marker('MEAL_PLAN.FOOTER_FAT'),
  } as const;

  #buildBars(): readonly MacroFooterBar[] {
    const totals = this.totals();
    const goals = this.goals();
    const format = this.fmt();
    const gramUnit = this.#transloco.translate('MACROS.GRAM_UNIT');
    const unset = this.isGoalsUnset();

    return [
      this.#buildBar(
        'kcal',
        this.#labelKeys.kcal,
        this.#labelKeys.kcal,
        totals.kcal,
        unset ? null : (goals?.kcal ?? null),
        '',
        format
      ),
      this.#buildBar(
        'protein',
        this.#labelKeys.protein,
        'MACROS.PROTEIN_SHORT',
        totals.proteinG,
        unset ? null : (goals?.proteinG ?? null),
        gramUnit,
        format
      ),
      this.#buildBar(
        'carbs',
        this.#labelKeys.carbs,
        'MACROS.CARBS_SHORT',
        totals.carbsG,
        unset ? null : (goals?.carbsG ?? null),
        gramUnit,
        format
      ),
      this.#buildBar(
        'fat',
        this.#labelKeys.fat,
        'MACROS.FAT_SHORT',
        totals.fatG,
        unset ? null : (goals?.fatG ?? null),
        gramUnit,
        format
      ),
    ];
  }

  #buildBar(
    id: MacroFooterBar['id'],
    labelKey: string,
    shortLabelKey: string,
    value: number,
    goal: number | null,
    unit: string,
    format: (value: number) => string
  ): MacroFooterBar {
    const valueText = goal === null ? `${format(value)}${unit}` : `${format(value)}/${format(goal)}${unit}`;
    const fillPercent = goal !== null && goal > 0 ? Math.min(100, Math.round((value / goal) * 100)) : 0;
    return { id, labelKey, shortLabelKey, valueText, fillPercent, isOver: goal !== null && value > goal };
  }
}
