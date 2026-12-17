import {
  bodyDialogButton,
  cleanupCookingModeTestState,
  click,
  setupCookingModeView as setup,
  text,
} from '../../testing/cooking-mode-view-harness';
import { createMockCookingRecipe } from '../../testing/mock-cooking-recipe';

describe('CookingModeView step dependencies', () => {
  afterEach(() => {
    cleanupCookingModeTestState();
  });

  it('should render the banner naming the dependency step with a quick jump back to it', async () => {
    const { el, fixture, httpTesting } = await setup();

    // Advancing to step-2 leaves step-1 (a timer step) incomplete, so its dependency stays open.
    click(el, 'cooking-next-button');
    await fixture.whenStable();

    expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');
    expect(text(el, 'cooking-dependency-text')).toBe('This step waits on Step 1 (Simmer sauce)');
    expect(text(el, 'cooking-dependency-jump-button')).toBe('Go to Step 1');

    click(el, 'cooking-dependency-jump-button');
    await fixture.whenStable();

    expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');
    expect(el.querySelector('[data-testid="cooking-dependency-banner"]')).toBeNull();

    httpTesting.verify();
  });

  it('should tick the banner countdown live while the dependency timer runs without touching the footer', async () => {
    vi.useFakeTimers();
    const { el, fixture, httpTesting } = await setup({ skipStable: true });
    await vi.advanceTimersByTimeAsync(0);

    click(el, 'cooking-timer-toggle-button');
    await vi.advanceTimersByTimeAsync(0);
    click(el, 'cooking-next-button');
    await vi.advanceTimersByTimeAsync(0);
    // The running dependency timer earns the soft confirmation; acknowledge to advance.
    bodyDialogButton('cooking-session-confirm-accept-button')?.click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(text(el, 'cooking-dependency-text')).toBe('This step waits on Step 1 (Simmer sauce) — 06:00 left');

    await vi.advanceTimersByTimeAsync(65_000);
    fixture.detectChanges();
    expect(text(el, 'cooking-dependency-text')).toBe('This step waits on Step 1 (Simmer sauce) — 04:55 left');

    // The banner never blocks or dims the footer: Previous and Next stay fully usable.
    const previous = el.querySelector<HTMLButtonElement>('[data-testid="cooking-previous-button"]');
    const next = el.querySelector<HTMLButtonElement>('[data-testid="cooking-next-button"]');
    expect(previous?.disabled).toBe(false);
    expect(next?.disabled).toBe(false);

    httpTesting.verify();
  });

  it('should clear the banner once the dependency timer completes the dependency', async () => {
    vi.useFakeTimers();
    const { el, fixture, httpTesting } = await setup({ skipStable: true });
    await vi.advanceTimersByTimeAsync(0);

    click(el, 'cooking-timer-toggle-button');
    await vi.advanceTimersByTimeAsync(0);
    click(el, 'cooking-next-button');
    await vi.advanceTimersByTimeAsync(0);
    bodyDialogButton('cooking-session-confirm-accept-button')?.click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="cooking-dependency-banner"]')).not.toBeNull();

    // Expiry completes step-1, which releases the banner; navigation was never blocked anyway.
    await vi.advanceTimersByTimeAsync(360_000);
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="cooking-dependency-banner"]')).toBeNull();

    click(el, 'cooking-next-button');
    await vi.advanceTimersByTimeAsync(0);
    expect(text(el, 'cooking-step-counter')).toBe('Step 3 of 3');

    httpTesting.verify();
  });

  it('should use the plain dependency copy when the dependency label repeats its step number', async () => {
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
            timerSeconds: 60,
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

    // No dependency timer yet: the banner names the dependency step without the redundant "(Step 1)" suffix.
    click(el, 'cooking-next-button');
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(text(el, 'cooking-dependency-text')).toBe('This step waits on Step 1');

    // With the dependency timer running: the plain copy carries the countdown, still without the label.
    click(el, 'cooking-previous-button');
    await vi.advanceTimersByTimeAsync(0);
    click(el, 'cooking-timer-toggle-button');
    await vi.advanceTimersByTimeAsync(0);
    click(el, 'cooking-next-button');
    await vi.advanceTimersByTimeAsync(0);
    bodyDialogButton('cooking-session-confirm-accept-button')?.click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(text(el, 'cooking-dependency-text')).toBe('This step waits on Step 1 — 01:00 left');

    httpTesting.verify();
  });

  it('should keep the dependency step fully interactive with no preview or back-to-latest UI anywhere', async () => {
    const { el, fixture, httpTesting } = await setup({
      recipe: createMockCookingRecipe({
        steps: [
          {
            id: 'step-1',
            order: 0,
            label: 'Simmer sauce',
            stepText: 'Simmer the sauce.',
            timerSeconds: 60,
            isBackground: false,
            ingredientIds: [],
          },
          {
            id: 'step-2',
            order: 1,
            label: 'Set eggs',
            stepText: 'Crack the eggs.',
            timerSeconds: 120,
            isBackground: false,
            dependsOnStepId: 'step-1',
            ingredientIds: [],
          },
          {
            id: 'step-3',
            order: 2,
            label: 'Serve',
            stepText: 'Serve hot.',
            isBackground: false,
            ingredientIds: [],
          },
        ],
      }),
    });

    // Starting the dependency timer and advancing leaves the dependency open on a timer-carrying step.
    click(el, 'cooking-timer-toggle-button');
    await fixture.whenStable();
    click(el, 'cooking-next-button');
    await fixture.whenStable();
    bodyDialogButton('cooking-session-confirm-accept-button')?.click();
    await fixture.whenStable();

    expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');
    expect(el.querySelector('[data-testid="cooking-dependency-banner"]')).not.toBeNull();

    // The timer card is live, not a read-only preview: the toggle starts this step's own timer.
    expect(text(el, 'cooking-timer-countdown')).toBe('02:00');
    const toggle = el.querySelector<HTMLButtonElement>('[data-testid="cooking-timer-toggle-button"]');
    expect(toggle?.disabled).toBe(false);
    toggle?.click();
    await fixture.whenStable();
    expect(text(el, 'cooking-timer-toggle-button')).toContain('Pause');

    // No Slice 3C preview surface survives anywhere in the view.
    expect(el.querySelector('[data-testid="cooking-preview-badge"]')).toBeNull();
    expect(el.querySelector('[data-testid="cooking-preview-live"]')).toBeNull();
    expect(el.querySelector('[data-testid="cooking-back-to-latest-button"]')).toBeNull();

    httpTesting.verify();
  });
});
