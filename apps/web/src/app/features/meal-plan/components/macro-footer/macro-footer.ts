import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';

import { calculateDailyMacros } from '@kajet/nutrition-engine';
import type { MealPlanEntryResponse } from '@kajet/shared-contracts';
import { createMeasureFormatter, injectActiveLocale } from '@shared/components';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { AlertTriangleIcon, ChevronRightIcon, WheatOffIcon } from '@ui/icon/icons';

import { qualifiesAsLighterTarget } from '../../models/meal-plan-entry-eligibility';
import { SwapAndSuggestDialogService } from '../../services/swap-and-suggest-dialog.service';
import type {
  MacroFooterBar,
  MacroFooterDescriptor,
  MacroFooterGoals,
  MacroFooterLighterTrigger,
} from './macro-footer.types';

@Component({
  selector: 'app-macro-footer',
  imports: [TranslocoPipe, ZenButton, ZenIcon],
  templateUrl: './macro-footer.html',
  styleUrl: './macro-footer.scss',
})
export class MacroFooter {
  readonly entries = input.required<readonly MealPlanEntryResponse[]>();
  readonly goals = input<MacroFooterGoals | null>(null);
  readonly isMacroMode = input(false);
  readonly planDate = input('');

  protected readonly hasMissingMacros = computed(() =>
    this.entries().some(entry => !entry.eatingOut && entry.computedMacros === null)
  );

  protected readonly bars = computed<readonly MacroFooterBar[]>(() => this.#buildBars());

  protected readonly totals = computed(() =>
    calculateDailyMacros(this.entries().map(entry => ({ macros: entry.computedMacros, eatingOut: entry.eatingOut })))
  );

  protected readonly lighterTrigger = computed<MacroFooterLighterTrigger | null>(() => {
    if (!this.isMacroMode()) return null;
    const kcalGoal = this.goals()?.kcal ?? null;
    if (kcalGoal === null) return null;
    const overKcal = this.totals().kcal - kcalGoal;
    if (overKcal <= 0) return null;
    const target = this.#pickLighterTarget();
    return target ? { entryId: target.id, overKcal } : null;
  });

  protected readonly overGoalText = computed(() =>
    this.#transloco.translate('MEAL_PLAN.FOOTER_OVER_GOAL', { kcal: this.fmt()(this.lighterTrigger()?.overKcal ?? 0) })
  );

  protected readonly alertTriangleIcon = AlertTriangleIcon;
  protected readonly chevronRightIcon = ChevronRightIcon;
  protected readonly wheatOffIcon = WheatOffIcon;

  protected readonly locale = injectActiveLocale();
  protected readonly fmt = computed(() => createMeasureFormatter(this.locale()));

  readonly #transloco = inject(TranslocoService);
  readonly #swapAndSuggest = inject(SwapAndSuggestDialogService);

  // `marker` keeps keys visible to the i18n key manager.
  readonly #labelKeys = {
    kcal: marker('MEAL_PLAN.FOOTER_KCAL'),
    protein: marker('MEAL_PLAN.FOOTER_PROTEIN'),
    carbs: marker('MEAL_PLAN.FOOTER_CARBS'),
    fat: marker('MEAL_PLAN.FOOTER_FAT'),
  } as const;

  protected openLighter(): void {
    const trigger = this.lighterTrigger();
    if (!trigger) return;
    this.#swapAndSuggest.openLighter(this.planDate(), trigger.entryId);
  }

  protected revealMissingMacroCard(): void {
    const card = document
      .querySelector<HTMLElement>('[data-testid="meal-card-macros-unavailable"]')
      ?.closest<HTMLElement>('.meal-card');
    card?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  }

  #buildBars(): readonly MacroFooterBar[] {
    const totals = this.totals();
    const goals = this.goals();
    const format = this.fmt();
    const gramUnit = this.#transloco.translate('MACROS.GRAM_UNIT');

    const descriptors: readonly MacroFooterDescriptor[] = [
      {
        id: 'kcal',
        labelKey: this.#labelKeys.kcal,
        value: totals.kcal,
        goal: goals?.kcal ?? null,
        unit: '',
      },
      {
        id: 'protein',
        labelKey: this.#labelKeys.protein,
        value: totals.proteinG,
        goal: goals?.proteinG ?? null,
        unit: gramUnit,
      },
      {
        id: 'fat',
        labelKey: this.#labelKeys.fat,
        value: totals.fatG,
        goal: goals?.fatG ?? null,
        unit: gramUnit,
      },
      {
        id: 'carbs',
        labelKey: this.#labelKeys.carbs,
        value: totals.carbsG,
        goal: goals?.carbsG ?? null,
        unit: gramUnit,
      },
    ];

    return descriptors.map(descriptor => this.#buildBar(descriptor, format));
  }

  #buildBar(descriptor: MacroFooterDescriptor, format: (value: number) => string): MacroFooterBar {
    const { id, labelKey, value, goal, unit } = descriptor;
    const valueText = goal === null ? `${format(value)}${unit}` : `${format(value)}/${format(goal)}${unit}`;
    const hasGoal = goal !== null;
    const fillPercent = goal !== null && goal > 0 ? Math.min(100, Math.round((value / goal) * 100)) : 0;
    return { id, labelKey, valueText, hasGoal, fillPercent, isOver: goal !== null && value > goal };
  }

  #pickLighterTarget(): MealPlanEntryResponse | null {
    let target: MealPlanEntryResponse | null = null;
    let max = -1;
    for (const entry of this.entries()) {
      if (!qualifiesAsLighterTarget(entry)) continue;
      const kcal = entry.computedMacros?.kcal ?? 0;
      if (kcal > max) {
        max = kcal;
        target = entry;
      }
    }
    return target;
  }
}
