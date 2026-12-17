const DATE_STRING_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Formats a local `Date` as a timezone-safe `YYYY-MM-DD` string built from local calendar
 * parts. Never uses `toISOString()`, which would shift local midnights across timezones.
 */
export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parses a `YYYY-MM-DD` string into a local-midnight `Date`, or `null` when malformed or impossible. */
export function parseLocalDateString(value: string): Date | null {
  if (!DATE_STRING_PATTERN.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return toLocalDateString(date) === value ? date : null;
}

/** True when `value` is a well-formed, calendar-real `YYYY-MM-DD` string. */
export function isValidDateString(value: string | null | undefined): value is string {
  return typeof value === 'string' && parseLocalDateString(value) !== null;
}

/** Returns today's local `YYYY-MM-DD` string. */
export function todayLocalString(): string {
  return toLocalDateString(new Date());
}

/** Adds (or subtracts, for negative values) whole days to a local `Date`, returning a new `Date`. */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Returns the Monday (ISO week start) of the week containing `date`, at local midnight. */
export function startOfIsoWeek(date: Date): Date {
  const shifted = addDays(date, -((date.getDay() + 6) % 7));
  return new Date(shifted.getFullYear(), shifted.getMonth(), shifted.getDate());
}

/** The Monday `YYYY-MM-DD` string of the week containing `date`. */
export function isoWeekStartString(dateString: string): string {
  const date = parseLocalDateString(dateString);
  return date ? toLocalDateString(startOfIsoWeek(date)) : dateString;
}

/** The seven local `YYYY-MM-DD` strings (Monday-Sunday) of the week containing `weekStart`. */
export function weekDateStrings(weekStart: string): readonly string[] {
  const start = parseLocalDateString(weekStart);
  if (!start) return [];
  return Array.from({ length: 7 }, (_unused, index) => toLocalDateString(addDays(start, index)));
}

/** Adds (or subtracts) whole weeks from a `YYYY-MM-DD` string, keeping local calendar semantics. */
export function shiftWeek(weekStart: string, weeks: number): string {
  const start = parseLocalDateString(weekStart);
  return start ? toLocalDateString(addDays(start, weeks * 7)) : weekStart;
}

/** Lexicographic day difference in whole days between two `YYYY-MM-DD` strings (b - a). */
export function diffInDays(a: string, b: string): number {
  const left = parseLocalDateString(a);
  const right = parseLocalDateString(b);
  if (!left || !right) return 0;
  return Math.round((right.getTime() - left.getTime()) / MS_PER_DAY);
}
