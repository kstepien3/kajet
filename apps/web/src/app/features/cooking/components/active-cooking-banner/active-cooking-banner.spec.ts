import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import type { UrgentTimerChipView } from '../../cooking-urgent-timer';
import { ActiveCookingBanner } from './active-cooking-banner';

describe('ActiveCookingBanner', () => {
  @Component({ template: '' })
  class CookRouteStub {}

  async function setup(
    overrides: {
      cookLink?: readonly string[];
      title?: string;
      stepText?: string;
      timerChip?: UrgentTimerChipView | null;
    } = {}
  ) {
    await TestBed.configureTestingModule({
      imports: [ActiveCookingBanner],
      providers: [provideRouter([{ path: 'cook/:id', component: CookRouteStub }])],
    }).compileComponents();

    const fixture = TestBed.createComponent(ActiveCookingBanner);
    fixture.componentRef.setInput('cookLink', overrides.cookLink ?? ['/cook', 'recipe-1']);
    fixture.componentRef.setInput('title', overrides.title ?? 'Shakshuka with Feta');
    fixture.componentRef.setInput('stepText', overrides.stepText ?? 'Step 2 of 3: Set eggs');
    fixture.componentRef.setInput(
      'timerChip',
      overrides.timerChip === undefined
        ? { stepId: 'step-1', label: 'Simmer sauce', countdown: '00:00', isFinishedUnacknowledged: true }
        : overrides.timerChip
    );
    await fixture.whenStable();

    return {
      fixture,
      component: fixture.componentInstance,
      el: fixture.nativeElement as HTMLElement,
      router: TestBed.inject(Router),
    };
  }

  function text(el: HTMLElement, testId: string): string {
    return el.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim() ?? '';
  }

  it('should render title, step text, and the timer chip from inputs', async () => {
    const { el } = await setup();

    const banner = el.querySelector('[data-testid="cooking-banner"]');
    expect(banner).not.toBeNull();
    expect(banner?.getAttribute('aria-label')).toBe('Active cooking session');
    expect(text(el, 'cooking-banner-title')).toBe('Shakshuka with Feta');
    expect(text(el, 'cooking-banner-step')).toBe('Step 2 of 3: Set eggs');

    const chip = el.querySelector('[data-testid="cooking-banner-timer"]');
    expect(chip?.textContent?.trim()).toBe('Simmer sauce · 00:00');
    expect(chip?.classList.contains('is-finished-unacknowledged')).toBe(true);

    expect(el.querySelector('[data-testid="cooking-banner-dismiss"]')?.getAttribute('aria-label')).toBe(
      'Discard cooking session'
    );
  });

  it('should omit the timer chip when timerChip is null', async () => {
    const { el } = await setup({ timerChip: null });

    expect(el.querySelector('[data-testid="cooking-banner-timer"]')).toBeNull();
  });

  it('should navigate to the cook link when tapped', async () => {
    const { el, fixture, router } = await setup({ cookLink: ['/cook', 'recipe-42'] });

    el.querySelector<HTMLAnchorElement>('[data-testid="cooking-banner-link"]')?.click();
    await fixture.whenStable();

    expect(router.url).toBe('/cook/recipe-42');
  });

  it('should emit dismiss without navigating when the ✕ button is clicked', async () => {
    const { component, el, fixture, router } = await setup();
    const dismissSpy = vi.fn();
    component.dismiss.subscribe(dismissSpy);
    const urlBeforeDismiss = router.url;

    el.querySelector<HTMLButtonElement>('[data-testid="cooking-banner-dismiss"]')?.click();
    await fixture.whenStable();

    expect(dismissSpy).toHaveBeenCalledTimes(1);
    expect(router.url).toBe(urlBeforeDismiss);
  });

  it('should render the ✕ as a circular target separated from the tap link by a divider', async () => {
    const { el } = await setup();

    expect(el.querySelector('[data-testid="cooking-banner-dismiss"]')?.getAttribute('data-shape')).toBe('circle');

    const children = [...(el.querySelector('[data-testid="cooking-banner"]')?.children ?? [])];
    expect(children.at(-2)?.classList.contains('cooking-banner-divider')).toBe(true);
    expect(children.at(-1)?.getAttribute('data-testid')).toBe('cooking-banner-dismiss');
  });
});
