import {
  cleanupCookingModeTestState,
  click,
  setupCookingModeView as setup,
  text,
} from '../../testing/cooking-mode-view-harness';
import { createMockCookingRecipe } from '../../testing/mock-cooking-recipe';

describe('CookingModeView step dependency preview', () => {
  afterEach(() => {
    cleanupCookingModeTestState();
  });

  it('should preview the next step in place with a waiting badge and swap the footer to Go back to latest step', async () => {
    const { el, fixture, httpTesting } = await setup();

    // step-1 carries a timer: advancing leaves it incomplete, so step-2's dependency stays open.
    click(el, 'cooking-next-button');
    await fixture.whenStable();
    expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3: Set eggs');

    click(el, 'cooking-next-button');
    await fixture.whenStable();

    // The cook stays on step-2; the preview shows step-3's content read-only in place.
    expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3: Set eggs');
    expect(text(el, 'cooking-preview-badge')).toBe('Preview — waiting for Step 1');
    expect(text(el, 'cooking-step-text')).toBe('Serve hot with crusty bread.');
    expect(el.querySelector('[data-testid="cooking-step-ingredients"]')).toBeNull();

    // The footer's primary control switches to Go back to latest step; Previous/Next are gone.
    expect(text(el, 'cooking-back-to-latest-button')).toBe('Go back to latest step');
    expect(el.querySelector('[data-testid="cooking-next-button"]')).toBeNull();
    expect(el.querySelector('[data-testid="cooking-previous-button"]')).toBeNull();

    // The badge is announced through a persistent polite live region.
    expect(el.querySelector('[aria-live="polite"]')?.textContent).toContain('Preview — waiting for Step 1');

    // No banner and no manual override ship with the preview gate (#39).
    expect(el.querySelector('[data-testid="cooking-dependency-banner"]')).toBeNull();
    expect(el.querySelector('[data-testid="cooking-mark-done-button"]')).toBeNull();

    httpTesting.verify();
  });

  it('should restore the Previous / Next row when Go back to latest step closes the preview', async () => {
    const { el, fixture, httpTesting } = await setup();

    click(el, 'cooking-next-button');
    click(el, 'cooking-next-button');
    await fixture.whenStable();
    expect(text(el, 'cooking-preview-badge')).toBe('Preview — waiting for Step 1');

    click(el, 'cooking-back-to-latest-button');
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="cooking-preview-badge"]')).toBeNull();
    expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3: Set eggs');
    expect(text(el, 'cooking-step-text')).toContain('cover until whites set');
    expect(el.querySelector('[data-testid="cooking-next-button"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="cooking-previous-button"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="cooking-back-to-latest-button"]')).toBeNull();

    httpTesting.verify();
  });

  it('should treat ArrowRight as a no-op and close the preview with ArrowLeft or Escape without exiting', async () => {
    const { el, fixture, httpTesting, navigateByUrlSpy } = await setup({ state: { returnTo: '/meal-plan' } });

    click(el, 'cooking-next-button');
    click(el, 'cooking-next-button');
    await fixture.whenStable();

    // ArrowRight never advances further while the preview is open.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(text(el, 'cooking-preview-badge')).toBe('Preview — waiting for Step 1');
    expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3: Set eggs');

    // ArrowLeft closes the preview and returns to the active step.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="cooking-preview-badge"]')).toBeNull();
    expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3: Set eggs');

    // Pressing Next again re-previews, and Escape closes the preview instead of exiting Cooking Mode.
    click(el, 'cooking-next-button');
    await fixture.whenStable();
    expect(text(el, 'cooking-preview-badge')).toBe('Preview — waiting for Step 1');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="cooking-preview-badge"]')).toBeNull();
    expect(navigateByUrlSpy).not.toHaveBeenCalled();

    httpTesting.verify();
  });

  it('should render the previewed step timer card read-only with a disabled toggle and no Reset', async () => {
    const { el, fixture, httpTesting } = await setup({
      recipe: createMockCookingRecipe({
        steps: [
          {
            id: 'step-1',
            order: 0,
            label: 'First',
            stepText: 'First.',
            timerSeconds: 60,
            isBackground: false,
            ingredientIds: [],
          },
          {
            id: 'step-2',
            order: 1,
            label: 'Second',
            stepText: 'Second.',
            isBackground: false,
            ingredientIds: [],
          },
          {
            id: 'step-3',
            order: 2,
            label: 'Third',
            stepText: 'Third.',
            isBackground: false,
            dependsOnStepId: 'step-1',
            ingredientIds: [],
          },
          {
            id: 'step-4',
            order: 3,
            label: 'Fourth',
            stepText: 'Fourth.',
            timerSeconds: 120,
            isBackground: false,
            ingredientIds: [],
          },
        ],
      }),
    });

    // Starting step-1's timer keeps step-3's dependency incomplete as the cook advances.
    click(el, 'cooking-timer-toggle-button');
    await fixture.whenStable();
    click(el, 'cooking-next-button');
    await fixture.whenStable();
    click(el, 'cooking-next-button');
    await fixture.whenStable();
    click(el, 'cooking-next-button');
    await fixture.whenStable();

    // The gated preview shows step-4 (a timer step) fully read-only.
    expect(text(el, 'cooking-preview-badge')).toBe('Preview — waiting for Step 1');
    expect(text(el, 'cooking-step-text')).toBe('Fourth.');
    expect(text(el, 'cooking-timer-countdown')).toBe('02:00');
    const toggle = el.querySelector<HTMLButtonElement>('[data-testid="cooking-timer-toggle-button"]');
    expect(toggle?.disabled).toBe(true);
    expect(el.querySelector('[data-testid="cooking-timer-reset-button"]')).toBeNull();

    httpTesting.verify();
  });

  it('should advance normally once timer expiry completes the dependency', async () => {
    vi.useFakeTimers();
    const { el, fixture, httpTesting } = await setup({ skipStable: true });
    await vi.advanceTimersByTimeAsync(0);

    // Start step-1's timer, advance to step-2, then hit the gate.
    click(el, 'cooking-timer-toggle-button');
    await vi.advanceTimersByTimeAsync(0);
    click(el, 'cooking-next-button');
    await vi.advanceTimersByTimeAsync(0);
    click(el, 'cooking-next-button');
    await vi.advanceTimersByTimeAsync(0);
    expect(text(el, 'cooking-preview-badge')).toBe('Preview — waiting for Step 1');

    // Expiry completes step-1 (3B); after closing the preview, Next advances normally.
    await vi.advanceTimersByTimeAsync(360_000);
    fixture.detectChanges();
    click(el, 'cooking-back-to-latest-button');
    await vi.advanceTimersByTimeAsync(0);
    click(el, 'cooking-next-button');
    await vi.advanceTimersByTimeAsync(0);
    expect(text(el, 'cooking-step-counter')).toBe('Step 3 of 3');
    expect(el.querySelector('[data-testid="cooking-preview-badge"]')).toBeNull();

    httpTesting.verify();
  });
});
