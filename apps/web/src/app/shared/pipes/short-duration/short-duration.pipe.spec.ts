import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';

import { ShortDurationPipe } from './short-duration.pipe';

describe('ShortDurationPipe', () => {
  function setup() {
    const pipe = TestBed.runInInjectionContext(() => new ShortDurationPipe());
    return { pipe, transloco: TestBed.inject(TranslocoService) };
  }

  it('should keep raw minutes below one hour', () => {
    const { pipe } = setup();

    expect(pipe.transform(0)).toBe('0 min');
    expect(pipe.transform(12)).toBe('12 min');
    expect(pipe.transform(59)).toBe('59 min');
  });

  it('should drop the minute part for whole hours', () => {
    const { pipe } = setup();

    expect(pipe.transform(60)).toBe('1 h');
    expect(pipe.transform(120)).toBe('2 h');
  });

  it('should split hours and remaining minutes', () => {
    const { pipe } = setup();

    expect(pipe.transform(100)).toBe('1 h 40 min');
    expect(pipe.transform(150)).toBe('2 h 30 min');
  });

  it('should follow the active language', () => {
    const { pipe, transloco } = setup();
    transloco.setActiveLang('pl');

    expect(pipe.transform(150)).toBe('2 godz 30 min');
    expect(pipe.transform(120)).toBe('2 godz');
    transloco.setActiveLang('en');
  });

  it('should return an empty string for missing durations', () => {
    const { pipe } = setup();

    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
  });
});
