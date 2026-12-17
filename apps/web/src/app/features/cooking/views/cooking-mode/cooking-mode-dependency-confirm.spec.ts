import {
  bodyDialogButton,
  cleanupCookingModeTestState,
  click,
  setupCookingModeView as setup,
  text,
} from '../../testing/cooking-mode-view-harness';
import { createMockCookingRecipe } from '../../testing/mock-cooking-recipe';

describe('CookingModeView step dependency confirmation', () => {
  afterEach(() => {
    cleanupCookingModeTestState();
  });

  describe('soft forward-entry confirmation', () => {
    it('should confirm on Next while the dependency timer runs, stay on Wait / stay, and advance on Continue anyway', async () => {
      vi.useFakeTimers();
      const { el, fixture, httpTesting } = await setup({ skipStable: true });
      await vi.advanceTimersByTimeAsync(0);

      // Start the dependency timer and burn 118s: the remaining 04:02 lands in the dialog copy.
      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(118_000);
      click(el, 'cooking-next-button');
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();

      expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');
      expect(document.body.querySelector('.zen-dialog-header h2')?.textContent).toBe(
        'Continue before the timer finishes?'
      );
      expect(document.body.textContent).toContain('Step 1 (Simmer sauce) still has 04:02 left.');
      expect(document.body.textContent).toContain('Continue to Step 2 anyway, or wait?');
      expect(bodyDialogButton('cooking-session-confirm-accept-button')?.textContent).toContain('Continue anyway');
      expect(bodyDialogButton('cooking-session-confirm-cancel-button')?.textContent).toContain('Wait / stay');

      // Wait / stay keeps the cook on the current step.
      bodyDialogButton('cooking-session-confirm-cancel-button')?.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');

      // A second Next re-prompts (staying does not acknowledge); Continue anyway advances.
      click(el, 'cooking-next-button');
      await vi.advanceTimersByTimeAsync(0);
      bodyDialogButton('cooking-session-confirm-accept-button')?.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');

      httpTesting.verify();
    });

    it('should use the plain confirmation body when the dependency label repeats its step number', async () => {
      vi.useFakeTimers();
      const { el, fixture, httpTesting } = await setup({
        skipStable: true,
        recipe: createMockCookingRecipe({
          steps: [
            {
              id: 'step-1',
              order: 0,
              label: 'Step 1',
              stepText: 'Simmer the sauce.',
              timerSeconds: 360,
              isBackground: false,
              ingredientIds: [],
            },
            {
              id: 'step-2',
              order: 1,
              label: 'Set eggs',
              stepText: 'Crack the eggs.',
              dependsOnStepId: 'step-1',
              isBackground: false,
              ingredientIds: [],
            },
          ],
        }),
      });
      await vi.advanceTimersByTimeAsync(0);

      // Start the dependency timer and burn 118s: the remaining 04:02 lands in the plain dialog copy.
      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(118_000);
      click(el, 'cooking-next-button');
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();

      expect(document.body.textContent).toContain('Step 1 still has 04:02 left.');
      expect(document.body.textContent).toContain('Continue to Step 2 anyway, or wait?');
      expect(document.body.textContent).not.toContain('(Step 1)');

      httpTesting.verify();
    });

    it('should not re-prompt after Continue anyway when navigating back and forth', async () => {
      vi.useFakeTimers();
      const { el, httpTesting } = await setup({ skipStable: true });
      await vi.advanceTimersByTimeAsync(0);

      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(0);
      click(el, 'cooking-next-button');
      await vi.advanceTimersByTimeAsync(0);
      bodyDialogButton('cooking-session-confirm-accept-button')?.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');

      // Previous and the next forward entry are both silent once the dependency is acknowledged.
      click(el, 'cooking-previous-button');
      await vi.advanceTimersByTimeAsync(0);
      expect(bodyDialogButton('cooking-session-confirm-accept-button')).toBeNull();
      expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');

      click(el, 'cooking-next-button');
      await vi.advanceTimersByTimeAsync(0);
      expect(bodyDialogButton('cooking-session-confirm-accept-button')).toBeNull();
      expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');

      httpTesting.verify();
    });

    it('should route ArrowRight through the same confirmation and stay put on Escape', async () => {
      vi.useFakeTimers();
      const { el, fixture, httpTesting, navigateByUrlSpy } = await setup({
        skipStable: true,
        state: { returnTo: '/meal-plan' },
      });
      await vi.advanceTimersByTimeAsync(0);

      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(0);

      // ArrowRight opens the same soft confirmation as the Next button.
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(bodyDialogButton('cooking-session-confirm-accept-button')).not.toBeNull();
      expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');

      // Escape while the dialog is open never exits Cooking Mode; the cook stays put.
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await vi.advanceTimersByTimeAsync(0);
      expect(navigateByUrlSpy).not.toHaveBeenCalled();
      expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');

      // Closing the dialog by its backdrop also stays on the current step.
      const dialog = document.body.querySelector('zen-dialog-host dialog[zen-dialog]');
      expect(dialog).not.toBeNull();
      const pointerDown = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 });
      Object.defineProperty(pointerDown, 'target', { value: dialog });
      dialog?.dispatchEvent(pointerDown);
      const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
      Object.defineProperty(clickEvent, 'target', { value: dialog });
      dialog?.dispatchEvent(clickEvent);
      await vi.advanceTimersByTimeAsync(0);
      expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');

      httpTesting.verify();
    });

    it('should advance without a dialog when the dependency timer is idle, paused, or finished', async () => {
      vi.useFakeTimers();
      const { el, fixture, httpTesting } = await setup({ skipStable: true });
      await vi.advanceTimersByTimeAsync(0);

      // Never started: plain advance.
      click(el, 'cooking-next-button');
      await vi.advanceTimersByTimeAsync(0);
      expect(bodyDialogButton('cooking-session-confirm-accept-button')).toBeNull();
      expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');
      click(el, 'cooking-previous-button');
      await vi.advanceTimersByTimeAsync(0);

      // Paused: plain advance.
      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(0);
      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(0);
      click(el, 'cooking-next-button');
      await vi.advanceTimersByTimeAsync(0);
      expect(bodyDialogButton('cooking-session-confirm-accept-button')).toBeNull();
      expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');
      click(el, 'cooking-previous-button');
      await vi.advanceTimersByTimeAsync(0);

      // Finished: plain advance (expiry also completed the dependency step).
      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(360_000);
      fixture.detectChanges();
      click(el, 'cooking-next-button');
      await vi.advanceTimersByTimeAsync(0);
      expect(bodyDialogButton('cooking-session-confirm-accept-button')).toBeNull();
      expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');

      httpTesting.verify();
    });

    it('should keep Previous, ArrowLeft, and pill jumps silent even while the dependency timer runs', async () => {
      vi.useFakeTimers();
      const { el, httpTesting } = await setup({ skipStable: true });
      await vi.advanceTimersByTimeAsync(0);

      // Acknowledge once via the dialog so the cook stands on step-2 with a running dependency step.
      click(el, 'cooking-timer-toggle-button');
      await vi.advanceTimersByTimeAsync(0);
      click(el, 'cooking-next-button');
      await vi.advanceTimersByTimeAsync(0);
      bodyDialogButton('cooking-session-confirm-accept-button')?.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');

      // Backward navigation never prompts, no matter the timer state.
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      await vi.advanceTimersByTimeAsync(0);
      expect(bodyDialogButton('cooking-session-confirm-accept-button')).toBeNull();
      expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');

      // Forward again is silent too: the dependency was already acknowledged.
      click(el, 'cooking-next-button');
      await vi.advanceTimersByTimeAsync(0);
      expect(bodyDialogButton('cooking-session-confirm-accept-button')).toBeNull();
      expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');

      // The Background Timer pill jump is silent as well.
      click(el, 'cooking-timer-pill-jump');
      await vi.advanceTimersByTimeAsync(0);
      expect(bodyDialogButton('cooking-session-confirm-accept-button')).toBeNull();
      expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');

      httpTesting.verify();
    });
  });
});
