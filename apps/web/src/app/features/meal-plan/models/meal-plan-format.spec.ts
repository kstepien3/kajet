import {
  createMeasureFormatter,
  formatDayOfMonth,
  formatFullDayHeading,
  formatWeekRange,
  formatWeekdayShort,
} from './meal-plan-format';

describe('meal-plan-format', () => {
  describe('formatWeekRange', () => {
    it('should format a Monday-Sunday range with Intl formatRange', () => {
      const en = formatWeekRange('2026-11-30', 'en');
      expect(en).toContain('Nov');
      expect(en).toContain('30');
      expect(en).toContain('Dec');
      expect(en).toContain('6');

      const pl = formatWeekRange('2026-11-30', 'pl');
      expect(pl).toContain('lis');
      expect(pl).toContain('gru');
    });

    it('should span month and year boundaries', () => {
      expect(formatWeekRange('2026-12-28', 'en')).toContain('Jan');
    });

    it('should return an empty string for an invalid week start', () => {
      expect(formatWeekRange('nope', 'en')).toBe('');
    });
  });

  describe('formatWeekdayShort', () => {
    it('should format the short weekday label per locale', () => {
      const monday = new Date(2026, 11, 14);
      expect(formatWeekdayShort(monday, 'en')).toBe('Mon');
      expect(formatWeekdayShort(monday, 'pl')).toBe('pon.');
    });
  });

  describe('formatDayOfMonth', () => {
    it('should format the day number', () => {
      expect(formatDayOfMonth(new Date(2026, 11, 14), 'en')).toBe('14');
    });
  });

  describe('formatFullDayHeading', () => {
    it('should format weekday, day, and month per locale', () => {
      const monday = new Date(2026, 11, 14);
      expect(formatFullDayHeading(monday, 'en')).toBe('Monday, December 14');
      expect(formatFullDayHeading(monday, 'pl')).toBe('poniedziałek, 14 grudnia');
    });
  });

  describe('createMeasureFormatter', () => {
    it('should format fractional portions with at most two decimals', () => {
      const format = createMeasureFormatter('en');
      expect(format(1.5)).toBe('1.5');
      expect(format(2)).toBe('2');
      expect(format(510)).toBe('510');
      expect(format(0.25)).toBe('0.25');
    });

    it('should format thousands per locale conventions', () => {
      expect(createMeasureFormatter('en')(1250)).toBe('1,250');
      expect(createMeasureFormatter('pl')(1250)).toBe('1250');
    });

    it('should return an empty string for non-finite values', () => {
      expect(createMeasureFormatter('en')(Number.NaN)).toBe('');
    });
  });
});
