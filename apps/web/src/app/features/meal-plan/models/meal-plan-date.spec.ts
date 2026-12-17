import {
  addDays,
  diffInDays,
  isoWeekStartString,
  isValidDateString,
  parseLocalDateString,
  shiftWeek,
  startOfIsoWeek,
  toLocalDateString,
  todayLocalString,
  weekDateStrings,
} from './meal-plan-date';

describe('meal-plan-date', () => {
  describe('toLocalDateString', () => {
    it('should format local calendar parts without timezone shifting', () => {
      expect(toLocalDateString(new Date(2026, 11, 14))).toBe('2026-12-14');
      expect(toLocalDateString(new Date(2026, 0, 1))).toBe('2026-01-01');
    });
  });

  describe('parseLocalDateString', () => {
    it('should parse a valid date string into a local-midnight Date', () => {
      const date = parseLocalDateString('2026-12-14');
      expect(date?.getFullYear()).toBe(2026);
      expect(date?.getMonth()).toBe(11);
      expect(date?.getDate()).toBe(14);
      expect(date?.getHours()).toBe(0);
    });

    it('should reject malformed or calendar-impossible strings', () => {
      expect(parseLocalDateString('2026-13-1')).toBeNull();
      expect(parseLocalDateString('2026-02-30')).toBeNull();
      expect(parseLocalDateString('14-12-2026')).toBeNull();
      expect(parseLocalDateString('')).toBeNull();
    });
  });

  describe('isValidDateString', () => {
    it('should narrow only well-formed calendar-real strings', () => {
      expect(isValidDateString('2026-12-14')).toBe(true);
      expect(isValidDateString('2026-02-30')).toBe(false);
      expect(isValidDateString(null)).toBe(false);
      expect(isValidDateString(undefined)).toBe(false);
    });
  });

  describe('addDays', () => {
    it('should add and subtract whole days without mutating the source date', () => {
      const source = new Date(2026, 11, 31);
      expect(toLocalDateString(addDays(source, 1))).toBe('2027-01-01');
      expect(toLocalDateString(addDays(source, -1))).toBe('2026-12-30');
      expect(toLocalDateString(source)).toBe('2026-12-31');
    });
  });

  describe('startOfIsoWeek', () => {
    it('should return the Monday of the containing week', () => {
      // 2026-12-14 is a Monday.
      expect(toLocalDateString(startOfIsoWeek(new Date(2026, 11, 14)))).toBe('2026-12-14');
      // Sunday rolls back to the same week's Monday.
      expect(toLocalDateString(startOfIsoWeek(new Date(2026, 11, 20)))).toBe('2026-12-14');
      // A Wednesday maps back two days.
      expect(toLocalDateString(startOfIsoWeek(new Date(2026, 11, 16)))).toBe('2026-12-14');
    });
  });

  describe('isoWeekStartString', () => {
    it('should map any day to its Monday string', () => {
      expect(isoWeekStartString('2026-12-20')).toBe('2026-12-14');
      expect(isoWeekStartString('2026-12-14')).toBe('2026-12-14');
    });
  });

  describe('weekDateStrings', () => {
    it('should list the seven Monday-Sunday dates of a week', () => {
      expect(weekDateStrings('2026-12-14')).toEqual([
        '2026-12-14',
        '2026-12-15',
        '2026-12-16',
        '2026-12-17',
        '2026-12-18',
        '2026-12-19',
        '2026-12-20',
      ]);
    });

    it('should return an empty list for an invalid week start', () => {
      expect(weekDateStrings('nope')).toEqual([]);
    });
  });

  describe('shiftWeek', () => {
    it('should move whole weeks while keeping local semantics', () => {
      expect(shiftWeek('2026-12-14', -1)).toBe('2026-12-07');
      expect(shiftWeek('2026-12-14', 1)).toBe('2026-12-21');
      expect(shiftWeek('2026-12-14', 0)).toBe('2026-12-14');
    });
  });

  describe('diffInDays', () => {
    it('should compute whole-day differences between local dates', () => {
      expect(diffInDays('2026-12-14', '2026-12-15')).toBe(1);
      expect(diffInDays('2026-12-15', '2026-12-14')).toBe(-1);
      expect(diffInDays('2026-12-14', '2026-12-14')).toBe(0);
    });

    it('should span month boundaries correctly', () => {
      expect(diffInDays('2026-12-31', '2027-01-01')).toBe(1);
    });
  });

  describe('todayLocalString', () => {
    it('should return a valid local date string', () => {
      expect(isValidDateString(todayLocalString())).toBe(true);
    });
  });
});
