import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { calculateDailyMacros } from '@kajet/nutrition-engine';
import type { MealPlanEntryResponse } from '@kajet/shared-contracts';
import { createMeasureFormatter, injectActiveLocale } from '@shared/components';
import { ZenBadge } from '@ui/badge';

import { ProfilePaths } from '@/features/profile/profile.paths';

import type { MacroFooterBar, MacroFooterDescriptor, MacroFooterGoals } from './macro-footer.types';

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
  readonly profilePath = input(`/${ProfilePaths.ROOT}`);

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
    const activeGoals = this.isGoalsUnset() ? null : goals;

    const descriptors: readonly MacroFooterDescriptor[] = [
      {
        id: 'kcal',
        labelKey: this.#labelKeys.kcal,
        shortLabelKey: this.#labelKeys.kcal,
        value: totals.kcal,
        goal: activeGoals?.kcal ?? null,
        unit: '',
      },
      {
        id: 'protein',
        labelKey: this.#labelKeys.protein,
        shortLabelKey: 'MACROS.PROTEIN_SHORT',
        value: totals.proteinG,
        goal: activeGoals?.proteinG ?? null,
        unit: gramUnit,
      },
      {
        id: 'carbs',
        labelKey: this.#labelKeys.carbs,
        shortLabelKey: 'MACROS.CARBS_SHORT',
        value: totals.carbsG,
        goal: activeGoals?.carbsG ?? null,
        unit: gramUnit,
      },
      {
        id: 'fat',
        labelKey: this.#labelKeys.fat,
        shortLabelKey: 'MACROS.FAT_SHORT',
        value: totals.fatG,
        goal: activeGoals?.fatG ?? null,
        unit: gramUnit,
      },
    ];

    return descriptors.map(descriptor => this.#buildBar(descriptor, format));
  }

  #buildBar(descriptor: MacroFooterDescriptor, format: (value: number) => string): MacroFooterBar {
    const { id, labelKey, shortLabelKey, value, goal, unit } = descriptor;
    const valueText = goal === null ? `${format(value)}${unit}` : `${format(value)}/${format(goal)}${unit}`;
    const fillPercent = goal !== null && goal > 0 ? Math.min(100, Math.round((value / goal) * 100)) : 0;
    return { id, labelKey, shortLabelKey, valueText, fillPercent, isOver: goal !== null && value > goal };
  }
}
