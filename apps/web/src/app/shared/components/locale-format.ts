import { computed, inject, type Signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

export type MeasureFormatter = (value: number) => string;

/** Reactive active Transloco language code for `Intl.*` formatters. */
export function injectActiveLocale(): Signal<string> {
  const transloco = inject(TranslocoService);
  return computed(() => {
    void transloco.activeLang();
    return transloco.getActiveLang();
  });
}

/**
 * Builds a locale-aware `Intl.NumberFormat` for fractional portions, grams/ml, and macro
 * totals. Rendered numbers pair with `font-variant-numeric: tabular-nums` in the stylesheet.
 */
export function createMeasureFormatter(locale: string): MeasureFormatter {
  const formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return value => (Number.isFinite(value) ? formatter.format(value) : '');
}
