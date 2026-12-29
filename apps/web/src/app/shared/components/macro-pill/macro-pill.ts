import { booleanAttribute, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { calculateRecipeMealMacros } from '@kajet/nutrition-engine';
import type { MacroProfile } from '@kajet/shared-contracts';

import { createMeasureFormatter, injectActiveLocale } from '../locale-format';

@Component({
  selector: 'app-macro-pill',
  imports: [TranslocoPipe],
  templateUrl: './macro-pill.html',
  styleUrl: './macro-pill.scss',
})
export class MacroPill {
  readonly macros = input<MacroProfile | null>(null);
  readonly isMacroMode = input(false, { transform: booleanAttribute });
  readonly portions = input<number>(1);
  readonly compact = input(false, { transform: booleanAttribute });
  /** Plain rust text instead of the filled pill (prototype meal-plan card language). */
  readonly plain = input(false, { transform: booleanAttribute });

  protected readonly scaledMacros = computed<MacroProfile | null>(() => {
    const base = this.macros();
    if (
      !base ||
      !Number.isFinite(base.kcal) ||
      !Number.isFinite(base.proteinG) ||
      !Number.isFinite(base.carbsG) ||
      !Number.isFinite(base.fatG)
    ) {
      return null;
    }
    const rawPortions = this.portions();
    const safePortions = Number.isFinite(rawPortions) && rawPortions > 0 ? rawPortions : 1;
    return calculateRecipeMealMacros(base, safePortions, 'portion', {});
  });

  protected readonly formattedMacros = computed(() => {
    const values = this.scaledMacros();
    if (!values) return null;
    const format = this.#fmt();
    return {
      kcal: format(values.kcal),
      proteinG: format(values.proteinG),
      carbsG: format(values.carbsG),
      fatG: format(values.fatG),
    };
  });

  protected readonly shouldRender = computed(() => {
    if (!this.isMacroMode()) return false;
    if (this.compact() && this.scaledMacros() === null) return false;
    return true;
  });

  readonly #locale = injectActiveLocale();
  readonly #fmt = computed(() => createMeasureFormatter(this.#locale()));
}
