/**
 * Timezone-safe local-calendar date helpers mirroring the planner app's
 * `meal-plan-date.ts` semantics, so specs can compute the exact `?date=` strings the
 * UI is expected to land on without importing app internals.
 */

const DATE_STRING_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Formats a local `Date` as a `YYYY-MM-DD` string from local calendar parts. */
export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parses a `YYYY-MM-DD` string into a local-midnight `Date`; throws on malformed input. */
export function parseLocalDateString(value: string): Date {
  if (!DATE_STRING_PATTERN.test(value)) throw new Error(`Not a YYYY-MM-DD string: "${value}"`);
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Today's local `YYYY-MM-DD` string (same clock the app falls back to). */
export function todayLocalString(): string {
  return toLocalDateString(new Date());
}

/** Adds (or subtracts, for negative values) whole days from a `YYYY-MM-DD` string. */
export function addDaysString(dateString: string, days: number): string {
  const date = parseLocalDateString(dateString);
  return toLocalDateString(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

/** The Monday (ISO week start) `YYYY-MM-DD` string of the week containing `dateString`. */
export function isoWeekStartString(dateString: string): string {
  const date = parseLocalDateString(dateString);
  const shifted = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
  return toLocalDateString(shifted);
}

/** Adds (or subtracts) whole weeks from a `YYYY-MM-DD` string. */
export function shiftWeekString(dateString: string, weeks: number): string {
  return addDaysString(dateString, weeks * 7);
}

/** The seven `YYYY-MM-DD` strings (Monday-Sunday) of the week containing `weekStart`. */
export function weekDateStrings(weekStart: string): readonly string[] {
  return Array.from({ length: 7 }, (_unused, index) => addDaysString(weekStart, index));
}

/** Full day heading exactly as the planner renders it (`weekday: long, day: numeric, month: long`). */
export function formatFullDayHeading(dateString: string, locale = 'en'): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(
    parseLocalDateString(dateString)
  );
}

/** Week range header exactly as the planner renders it (`formatRange` over the Mon-Sunday week). */
export function formatWeekRangeLabel(weekStart: string, locale = 'en'): string {
  const start = parseLocalDateString(weekStart);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).formatRange(start, end);
}
