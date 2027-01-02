import { parseLocalDateString } from '@/features/meal-plan';

/** Locale-aware `Intl.DateTimeFormat` range across two local `YYYY-MM-DD` days. */
export function formatDateRange(start: string, end: string, locale: string): string {
  const fromDate = parseLocalDateString(start);
  const toDate = parseLocalDateString(end);
  if (!fromDate || !toDate) return '';
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).formatRange(fromDate, toDate);
}

/** Short localized date for a source's `planDate`. */
export function formatShortDate(dateString: string, locale: string): string {
  const date = parseLocalDateString(dateString);
  return date ? new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(date) : '';
}

/** Localized short date for a Pantry Staple's `lastBoughtAt` ISO timestamp. */
export function formatLastBoughtDate(isoTimestamp: string, locale: string): string {
  const date = new Date(isoTimestamp);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(date);
}
