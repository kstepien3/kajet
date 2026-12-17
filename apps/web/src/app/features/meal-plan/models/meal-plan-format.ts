import { addDays, parseLocalDateString } from './meal-plan-date';

export interface MeasureFormatter {
  (value: number): string;
}

/**
 * Locale-aware `Intl.DateTimeFormat` week range header (e.g. `Nov 30 – Dec 6` / `30 lis – 6 gru`),
 * spanning the Monday-Sunday week containing `weekStart`. Returns an empty string for an
 * unparseable week start.
 */
export function formatWeekRange(weekStart: string, locale: string): string {
  const start = parseLocalDateString(weekStart);
  if (!start) return '';
  const end = addDays(start, 6);
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).formatRange(start, end);
}

/** Short weekday label for the day strip (e.g. `Mon` / `pon.`). */
export function formatWeekdayShort(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
}

/** Day-of-month number for the day strip (e.g. `14`). */
export function formatDayOfMonth(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric' }).format(date);
}

/** Full day heading (e.g. `Monday, December 14` / `poniedziałek, 14 grudnia`). */
export function formatFullDayHeading(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
}

/**
 * Builds a locale-aware `Intl.NumberFormat` for fractional portions, grams/ml, and macro
 * totals. Rendered numbers pair with `font-variant-numeric: tabular-nums` in the stylesheet.
 */
export function createMeasureFormatter(locale: string): MeasureFormatter {
  const formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return value => (Number.isFinite(value) ? formatter.format(value) : '');
}
