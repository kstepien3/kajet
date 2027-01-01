import { TestBed } from '@angular/core/testing';

import { DayStrip, type DayStripDay } from './day-strip';

function makeDay(overrides: Partial<DayStripDay> = {}): DayStripDay {
  return {
    date: '2026-12-28',
    weekdayLabel: 'Mon',
    dayNumber: '28',
    isSelected: false,
    isToday: false,
    mealCount: 0,
    ...overrides,
  };
}

describe('DayStrip', () => {
  async function setup(inputs: { mode?: 'single' | 'multi'; days?: readonly DayStripDay[] } = {}) {
    await TestBed.configureTestingModule({
      imports: [DayStrip],
    }).compileComponents();

    const fixture = TestBed.createComponent(DayStrip);
    fixture.componentRef.setInput('days', inputs.days ?? [makeDay(), makeDay({ date: '2026-12-29', dayNumber: '29' })]);
    if (inputs.mode !== undefined) fixture.componentRef.setInput('mode', inputs.mode);
    await fixture.whenStable();

    const daySelected = vi.fn();
    const dayToggled = vi.fn();
    fixture.componentInstance.daySelected.subscribe(daySelected);
    fixture.componentInstance.dayToggled.subscribe(dayToggled);

    return { fixture, el: fixture.nativeElement as HTMLElement, daySelected, dayToggled };
  }

  it('should emit daySelected on tap in single mode', async () => {
    const { el, daySelected, dayToggled } = await setup({ mode: 'single' });

    el.querySelector<HTMLButtonElement>('[data-testid="day-strip-day"]')?.click();

    expect(daySelected).toHaveBeenCalledWith('2026-12-28');
    expect(dayToggled).not.toHaveBeenCalled();
  });

  it('should emit dayToggled on tap in multi mode without emitting daySelected', async () => {
    const { el, daySelected, dayToggled } = await setup({ mode: 'multi' });

    el.querySelector<HTMLButtonElement>('[data-testid="day-strip-day"]')?.click();

    expect(dayToggled).toHaveBeenCalledWith('2026-12-28');
    expect(daySelected).not.toHaveBeenCalled();
  });

  it('should reflect isSelected in aria-pressed in multi mode', async () => {
    const { el } = await setup({
      mode: 'multi',
      days: [makeDay({ isSelected: true }), makeDay({ date: '2026-12-29', dayNumber: '29', isSelected: false })],
    });

    const days = [...el.querySelectorAll<HTMLButtonElement>('[data-testid="day-strip-day"]')];
    expect(days[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(days[1]?.getAttribute('aria-pressed')).toBe('false');
  });

  it('should omit aria-pressed only for unselected days, mirroring the pressed state in both modes', async () => {
    const { el } = await setup({
      mode: 'single',
      days: [makeDay({ isSelected: true }), makeDay({ date: '2026-12-29', dayNumber: '29' })],
    });

    const days = [...el.querySelectorAll<HTMLButtonElement>('[data-testid="day-strip-day"]')];
    expect(days[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(days[1]?.getAttribute('aria-pressed')).toBe('false');
  });

  it('should render the selected day as solid primary and deselected days as outline', async () => {
    const { el } = await setup({
      mode: 'multi',
      days: [makeDay({ isSelected: true }), makeDay({ date: '2026-12-29', dayNumber: '29' })],
    });

    const days = [...el.querySelectorAll('[data-testid="day-strip-day"]')];
    expect(days[0]?.getAttribute('data-color')).toBe('primary');
    expect(days[0]?.getAttribute('data-variant')).toBe('solid');
    expect(days[1]?.getAttribute('data-color')).toBe('neutral');
    expect(days[1]?.getAttribute('data-variant')).toBe('outline');
  });

  it('should dim only unselected days in multi mode', async () => {
    const { el } = await setup({
      mode: 'multi',
      days: [makeDay({ isSelected: true }), makeDay({ date: '2026-12-29', dayNumber: '29' })],
    });

    const days = [...el.querySelectorAll<HTMLElement>('[data-testid="day-strip-day"]')];
    expect(days[0]?.classList.contains('is-dim')).toBe(false);
    expect(days[1]?.classList.contains('is-dim')).toBe(true);
  });

  it('should not dim days in single mode', async () => {
    const { el } = await setup({ mode: 'single' });

    expect(el.querySelector('.day-cell.is-dim')).toBeNull();
  });

  it('should show meal dots only for days with planned meals', async () => {
    const { el } = await setup({
      days: [makeDay({ mealCount: 2 }), makeDay({ date: '2026-12-29', dayNumber: '29', mealCount: 0 })],
    });

    const days = [...el.querySelectorAll('[data-testid="day-strip-day"]')];
    expect(days[0]?.querySelector('[data-testid="day-meal-dot"]')).not.toBeNull();
    expect(days[1]?.querySelector('[data-testid="day-meal-dot"]')).toBeNull();
  });
});
