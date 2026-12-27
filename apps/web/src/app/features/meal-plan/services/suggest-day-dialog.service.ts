import { inject, Service } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { createMeasureFormatter, injectActiveLocale } from '@shared/components';
import { type ZenDialogRef, ZenDialogService } from '@ui/dialog';
import { SparklesIcon } from '@ui/icon/icons';

import { AuthStore } from '@/core/auth';

import { SuggestDayDialog } from '../components/suggest-day-dialog/suggest-day-dialog';

@Service()
export class SuggestDayDialogService {
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);
  readonly #authStore = inject(AuthStore);
  readonly #locale = injectActiveLocale();

  // `marker` keeps keys visible to the i18n key manager.
  readonly #titleKey = marker('MEAL_PLAN.SUGGEST_DAY_TITLE');
  readonly #goalSubtitleKey = marker('MEAL_PLAN.SUGGEST_DAY_GOAL_SUBTITLE');

  open(planDate: string): ZenDialogRef<void> {
    const description = this.#goalSubtitle();
    return this.#dialog.open(SuggestDayDialog, {
      header: this.#transloco.translate(this.#titleKey),
      icon: SparklesIcon,
      ...(description !== null ? { description } : {}),
      closeLabel: this.#transloco.translate('COMMON.CLOSE'),
      size: 'md',
      inputs: { planDate },
    });
  }

  /** The goal-tailored subtitle is a Macro Mode-only affordance (Parents Test). */
  #goalSubtitle(): string | null {
    if (!this.#authStore.isMacroMode()) return null;
    const kcalGoal = this.#authStore.user()?.dailyKcalGoal;
    if (kcalGoal === null || kcalGoal === undefined) return null;
    return this.#transloco.translate(this.#goalSubtitleKey, {
      kcal: createMeasureFormatter(this.#locale())(kcalGoal),
    });
  }
}
