import { addDays, parseLocalDateString, toLocalDateString } from '@/features/meal-plan';

export const SELECTED_DATES_STORAGE_PREFIX = 'kajet:shopping-list:selected-dates:';

/** Number of days in the default rolling Shopping List window. */
export const DEFAULT_WINDOW_DAYS = 7;

/** localStorage key holding the selected-date selection for one `anchorDate`. */
export function selectedDatesKey(anchorDate: string): string {
  return `${SELECTED_DATES_STORAGE_PREFIX}${anchorDate}`;
}

/** Adds (or subtracts, for negative values) whole days to a local `YYYY-MM-DD` string. */
export function addDaysToDateString(dateString: string, days: number): string {
  const date = parseLocalDateString(dateString);
  return date ? toLocalDateString(addDays(date, days)) : dateString;
}

/** The default rolling selection starting at `anchorDate`. */
export function defaultSelectedDates(anchorDate: string): string[] {
  return Array.from({ length: DEFAULT_WINDOW_DAYS }, (_unused, index) => addDaysToDateString(anchorDate, index));
}
