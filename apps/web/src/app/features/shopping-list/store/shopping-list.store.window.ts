const STORAGE_KEY_PREFIX = 'kajet:shopping-list:selected-dates:';

/** localStorage key holding the selected-date selection for one `anchorDate`. */
export function selectedDatesKey(anchorDate: string): string {
  return `${STORAGE_KEY_PREFIX}${anchorDate}`;
}

export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(dateString: string, days: number): string {
  const [year, month, day] = dateString.split('-').map(Number);
  return toLocalDateString(new Date(year, month - 1, day + days));
}

export function todayLocalString(): string {
  return toLocalDateString(new Date());
}

/** The default 7-day rolling selection starting at `anchorDate`. */
export function defaultSelectedDates(anchorDate: string): string[] {
  return Array.from({ length: 7 }, (_unused, index) => addDays(anchorDate, index));
}
