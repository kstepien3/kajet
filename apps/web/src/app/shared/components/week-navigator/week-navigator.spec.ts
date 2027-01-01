import { TestBed } from '@angular/core/testing';

import { WeekNavigator } from './week-navigator';

describe('WeekNavigator', () => {
  async function setup(inputs: { disablePrevious?: boolean; showToday?: boolean } = {}) {
    await TestBed.configureTestingModule({
      imports: [WeekNavigator],
    }).compileComponents();

    const fixture = TestBed.createComponent(WeekNavigator);
    fixture.componentRef.setInput('weekLabel', 'Dec 28 – Jan 3');
    if (inputs.disablePrevious !== undefined) fixture.componentRef.setInput('disablePrevious', inputs.disablePrevious);
    if (inputs.showToday !== undefined) fixture.componentRef.setInput('showToday', inputs.showToday);
    await fixture.whenStable();

    const previousWeek = vi.fn();
    const nextWeek = vi.fn();
    const goToToday = vi.fn();
    fixture.componentInstance.previousWeek.subscribe(previousWeek);
    fixture.componentInstance.nextWeek.subscribe(nextWeek);
    fixture.componentInstance.goToToday.subscribe(goToToday);

    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, previousWeek, nextWeek, goToToday };
  }

  it('should render the week range label', async () => {
    const { el } = await setup();

    expect(el.querySelector('[data-testid="week-range-label"]')?.textContent).toBe('Dec 28 – Jan 3');
  });

  it('should disable the previous button when disablePrevious is set', async () => {
    const { el } = await setup({ disablePrevious: true });

    expect(el.querySelector<HTMLButtonElement>('[data-testid="week-previous"]')?.disabled).toBe(true);
  });

  it('should keep the previous button enabled when disablePrevious is not set', async () => {
    const { el } = await setup();

    expect(el.querySelector<HTMLButtonElement>('[data-testid="week-previous"]')?.disabled).toBe(false);
  });

  it('should keep the next button enabled and emit nextWeek on click', async () => {
    const { el, nextWeek } = await setup({ disablePrevious: true });

    const next = el.querySelector<HTMLButtonElement>('[data-testid="week-next"]');
    expect(next?.disabled).toBe(false);
    next?.click();

    expect(nextWeek).toHaveBeenCalledTimes(1);
  });

  it('should emit previousWeek on click', async () => {
    const { el, previousWeek } = await setup();

    el.querySelector<HTMLButtonElement>('[data-testid="week-previous"]')?.click();

    expect(previousWeek).toHaveBeenCalledTimes(1);
  });

  it('should hide the today button by default', async () => {
    const hidden = await setup();

    expect(hidden.el.querySelector('[data-testid="week-today"]')).toBeNull();
  });

  it('should emit goToToday when the today button is shown', async () => {
    const { el, goToToday } = await setup({ showToday: true });

    const today = el.querySelector<HTMLButtonElement>('[data-testid="week-today"]');
    expect(today).not.toBeNull();
    today?.click();

    expect(goToToday).toHaveBeenCalledTimes(1);
  });
});
