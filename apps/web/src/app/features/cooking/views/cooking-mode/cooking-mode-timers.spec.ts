import { vi } from 'vitest';

import {
  bodyDialogButton,
  cleanupCookingModeTestState,
  click,
  setupCookingModeView as setup,
  text,
} from '../../testing/cooking-mode-view-harness';

describe('CookingModeView timers & guards', () => {
  afterEach(() => {
    cleanupCookingModeTestState();
  });

  describe('step timer card', () => {
    it('should show the full duration with a Start action and no Reset before the timer starts', async () => {
      const { el, httpTesting } = await setup();

      expect(text(el, 'cooking-timer-countdown')).toBe('06:00');
      expect(text(el, 'cooking-timer-toggle-button')).toContain('Start timer');
      expect(el.querySelector('[data-testid="cooking-timer-reset-button"]')).toBeNull();
      expect(el.querySelector('[data-testid="cooking-timer-bar"]')).toBeNull();

      httpTesting.verify();
    });

    it('should hide the timer card on steps without timerSeconds', async () => {
      const { el, fixture, httpTesting } = await setup();

      click(el, 'cooking-next-button');
      await fixture.whenStable();
      expect(el.querySelector('[data-testid="cooking-timer-card"]')).toBeNull();

      httpTesting.verify();
    });

    it('should tick the countdown live, freeze it on pause, and drop the entry on reset', async () => {
      vi.useFakeTimers();
      const { el, fixture, httpTesting } = await setup({ skipStable: true });
      await vi.advanceTimersByTimeAsync(0);

      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(0);
      expect(text(el, 'cooking-timer-toggle-button')).toContain('Pause');
      expect(el.querySelector('[data-testid="cooking-timer-reset-button"]')).not.toBeNull();

      await vi.advanceTimersByTimeAsync(65_000);
      fixture.detectChanges();
      expect(text(el, 'cooking-timer-countdown')).toBe('04:55');

      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(120_000);
      fixture.detectChanges();
      expect(text(el, 'cooking-timer-countdown')).toBe('04:55');

      click(el, 'cooking-timer-reset-button');
      await vi.advanceTimersByTimeAsync(0);
      expect(text(el, 'cooking-timer-countdown')).toBe('06:00');
      expect(el.querySelector('[data-testid="cooking-timer-reset-button"]')).toBeNull();
      expect(text(el, 'cooking-timer-toggle-button')).toContain('Start timer');

      httpTesting.verify();
    });

    it('should offer Restart on a finished timer and restart the round from the step duration', async () => {
      vi.useFakeTimers();
      const { el, fixture, httpTesting, store } = await setup({ skipStable: true });
      await vi.advanceTimersByTimeAsync(0);

      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(360_000);
      fixture.detectChanges();

      const toggle = el.querySelector<HTMLButtonElement>('[data-testid="cooking-timer-toggle-button"]');
      expect(text(el, 'cooking-timer-toggle-button')).toContain('Restart');

      toggle?.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(store.timers()['step-1']).toMatchObject({ isRunning: true, remainingSeconds: 360 });
      expect(text(el, 'cooking-timer-countdown')).toBe('06:00');

      httpTesting.verify();
    });

    it('should finish on expiry with the terracotta pill, then acknowledge on pill click', async () => {
      vi.useFakeTimers();
      const { el, fixture, httpTesting, store } = await setup({ skipStable: true });
      await vi.advanceTimersByTimeAsync(0);

      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(360_000);
      fixture.detectChanges();

      expect(store.completedStepIds()).toEqual(['step-1']);
      expect(text(el, 'cooking-timer-countdown')).toBe('00:00');
      // A finished timer offers Restart, not a fresh Start (the round replays from the step duration).
      expect(text(el, 'cooking-timer-toggle-button')).toContain('Restart');

      const pill = el.querySelector<HTMLElement>('[data-testid="cooking-timer-pill"]');
      expect(pill?.classList.contains('cooking-timer-pill-finished')).toBe(true);
      // The container carries the finished flag; the jump zone and the ✕ live INSIDE the pill.
      expect(pill?.getAttribute('data-finished')).toBe('true');
      expect(pill?.querySelector('[data-testid="cooking-timer-pill-jump"]')).not.toBeNull();
      expect(pill?.querySelector('[data-testid="cooking-timer-pill-dismiss"]')).not.toBeNull();

      click(el, 'cooking-timer-pill-jump');
      await vi.advanceTimersByTimeAsync(0);
      expect(store.timers()['step-1'].isAcknowledged).toBe(true);
      expect(
        el.querySelector('[data-testid="cooking-timer-pill"]')?.classList.contains('cooking-timer-pill-finished')
      ).toBe(false);

      // Acknowledged: the calm pill loses the finished flag, the ✕ stays (dismissal is
      // finished-only), and the frozen 00:00 remains.
      const acknowledged = el.querySelector<HTMLElement>('[data-testid="cooking-timer-pill"]');
      expect(acknowledged?.getAttribute('data-finished')).toBeNull();
      expect(acknowledged?.querySelector('[data-testid="cooking-timer-pill-dismiss"]')).not.toBeNull();
      expect(text(el, 'cooking-timer-pill-label')).toBe('Simmer sauce: 00:00');

      httpTesting.verify();
    });
  });

  describe('Background Timer bar', () => {
    it('should pin a pill with the step label and countdown, and jump back on click', async () => {
      vi.useFakeTimers();
      const { el, fixture, httpTesting } = await setup({ skipStable: true });
      await vi.advanceTimersByTimeAsync(0);

      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(60_000);
      fixture.detectChanges();

      const bar = el.querySelector('[data-testid="cooking-timer-bar"]');
      expect(bar).not.toBeNull();
      expect(text(el, 'cooking-timer-pill-label')).toBe('Simmer sauce: 05:00');
      // A running pill stays calm: no finished flag, and the jump zone is the pill's only tap.
      const pill = el.querySelector<HTMLElement>('[data-testid="cooking-timer-pill"]');
      expect(pill?.getAttribute('data-finished')).toBeNull();
      expect(pill?.querySelector('[data-testid="cooking-timer-pill-jump"]')).not.toBeNull();

      // Jump away to another step (acknowledging the soft confirmation the running dependency earns),
      // then use the pill to come back.
      click(el, 'cooking-next-button');
      await vi.advanceTimersByTimeAsync(0);
      bodyDialogButton('cooking-session-confirm-accept-button')?.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');
      expect(el.querySelector('[data-testid="cooking-timer-bar"]')).not.toBeNull();

      click(el, 'cooking-timer-pill-jump');
      await vi.advanceTimersByTimeAsync(0);
      expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');

      httpTesting.verify();
    });

    it('should show the ✕ only on finished pills and dismiss without navigating', async () => {
      vi.useFakeTimers();
      const { el, fixture, httpTesting, store } = await setup({ skipStable: true });
      await vi.advanceTimersByTimeAsync(0);

      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="cooking-timer-pill-dismiss"]')).toBeNull();

      // A paused pill stays calm and never carries a ✕.
      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="cooking-timer-pill-dismiss"]')).toBeNull();

      // Resume and run to expiry: the finished pill gains the ✕ inside the pill.
      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(360_000);
      fixture.detectChanges();
      const dismiss = el.querySelector<HTMLButtonElement>('[data-testid="cooking-timer-pill-dismiss"]');
      expect(dismiss).not.toBeNull();
      expect(dismiss?.getAttribute('aria-label')).toBe('Dismiss finished timer');
      const finishedPill = el.querySelector<HTMLElement>('[data-testid="cooking-timer-pill"]');
      expect(finishedPill?.contains(dismiss)).toBe(true);

      // Acknowledging keeps the ✕ (finished pills only) on the now-calm pill.
      click(el, 'cooking-timer-pill-jump');
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(store.timers()['step-1'].isAcknowledged).toBe(true);
      expect(el.querySelector('[data-testid="cooking-timer-pill-dismiss"]')).not.toBeNull();

      // The ✕ removes the timer entry without moving the cook off the current step.
      click(el, 'cooking-next-button');
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');

      el.querySelector<HTMLButtonElement>('[data-testid="cooking-timer-pill-dismiss"]')?.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(store.timers()['step-1']).toBeUndefined();
      expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');
      expect(el.querySelector('[data-testid="cooking-timer-bar"]')).toBeNull();

      httpTesting.verify();
    });
  });

  describe('header mute toggle & Screen awake indicator', () => {
    it('should keep the mute toggle visible from the start and flip aria-pressed', async () => {
      const { el, fixture, httpTesting, store } = await setup();

      // The toggle is always visible (prototype parity): the cook can silence the chime
      // preemptively, before any timer exists.
      const mute = el.querySelector<HTMLButtonElement>('[data-testid="cooking-mute-button"]');
      expect(mute).not.toBeNull();
      expect(mute?.getAttribute('aria-pressed')).toBe('false');

      mute?.click();
      await fixture.whenStable();
      expect(store.isMuted()).toBe(true);
      expect(mute?.getAttribute('aria-pressed')).toBe('true');

      httpTesting.verify();
    });

    it('should request the screen wake lock on open, show the indicator, and release on destroy', async () => {
      const sentinel = {
        released: false,
        release: vi.fn(() => {
          sentinel.released = true;
          return Promise.resolve();
        }),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
      const request = vi.fn(() => Promise.resolve(sentinel));
      Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });

      const { el, fixture, httpTesting } = await setup();
      await fixture.whenStable();

      expect(request).toHaveBeenCalledWith('screen');
      expect(el.querySelector('[data-testid="cooking-screen-awake"]')).not.toBeNull();

      fixture.destroy();
      expect(sentinel.release).toHaveBeenCalledTimes(1);

      httpTesting.verify();
    });

    it('should hide the indicator when the browser does not support Wake Lock', async () => {
      const { el, httpTesting } = await setup();
      expect(el.querySelector('[data-testid="cooking-screen-awake"]')).toBeNull();
      httpTesting.verify();
    });
  });

  describe('discard guards', () => {
    it('should confirm before discarding active timers on Close and leave on accept', async () => {
      const { el, fixture, httpTesting, navigateByUrlSpy } = await setup({ state: { returnTo: '/meal-plan' } });

      click(el, 'cooking-timer-toggle-button');
      await fixture.whenStable();

      click(el, 'cooking-close-button');
      await fixture.whenStable();
      expect(navigateByUrlSpy).not.toHaveBeenCalled();
      expect(bodyDialogButton('cooking-session-confirm-accept-button')).not.toBeNull();

      bodyDialogButton('cooking-session-confirm-accept-button')?.click();
      await fixture.whenStable();
      expect(navigateByUrlSpy).toHaveBeenCalledWith('/meal-plan');

      httpTesting.verify();
    });

    it('should keep the session and timers when the discard confirmation is cancelled', async () => {
      const { el, fixture, httpTesting, navigateByUrlSpy, store } = await setup({ state: { returnTo: '/meal-plan' } });

      click(el, 'cooking-timer-toggle-button');
      await fixture.whenStable();

      click(el, 'cooking-close-button');
      await fixture.whenStable();
      bodyDialogButton('cooking-session-confirm-cancel-button')?.click();
      await fixture.whenStable();

      expect(navigateByUrlSpy).not.toHaveBeenCalled();
      expect(store.timers()['step-1'].isRunning).toBe(true);

      httpTesting.verify();
    });

    it('should leave without asking while a timer is only paused', async () => {
      const { el, fixture, httpTesting, navigateByUrlSpy } = await setup({ state: { returnTo: '/meal-plan' } });

      click(el, 'cooking-timer-toggle-button');
      await fixture.whenStable();
      click(el, 'cooking-timer-toggle-button');
      await fixture.whenStable();

      click(el, 'cooking-close-button');
      await fixture.whenStable();
      expect(bodyDialogButton('cooking-session-confirm-accept-button')).toBeNull();
      expect(navigateByUrlSpy).toHaveBeenCalledWith('/meal-plan');

      httpTesting.verify();
    });
  });
});
