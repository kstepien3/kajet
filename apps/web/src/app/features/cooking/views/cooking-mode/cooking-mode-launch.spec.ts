import { vi } from 'vitest';

import { COOKING_SESSION_STORAGE_KEY } from '../../cooking-session.record';
import {
  bodyDialogButton,
  cleanupCookingModeTestState,
  click,
  runningTimer,
  setupCookingModeView as setup,
  storedSession,
  text,
} from '../../testing/cooking-mode-view-harness';
import { createMockCookingRecipe } from '../../testing/mock-cooking-recipe';

describe('CookingModeView session launch resolution', () => {
  const recipe = createMockCookingRecipe();
  const OTHER_RECIPE_ID = '44444444-4444-4444-8444-444444444444';

  afterEach(() => {
    cleanupCookingModeTestState();
  });

  it('should resume progress, portions, and timers from the stored session on reload', async () => {
    vi.useFakeTimers();
    const { el, fixture, httpTesting } = await setup({
      state: null,
      skipStable: true,
      stored: storedSession({
        cookPortions: 4,
        currentStepIndex: 1,
        timers: { 'step-1': runningTimer('step-1', Date.now() + 300_000) },
      }),
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');
    // 4 portions double the base quantities (baseServings: 2); step 2 lists eggs in pcs.
    const quantities = Array.from(el.querySelectorAll('[data-testid="cooking-step-ingredient-quantity"]')).map(node =>
      node.textContent?.trim()
    );
    expect(quantities).toEqual(['8 pcs']);
    expect(text(el, 'cooking-timer-pill-label')).toBe('Simmer sauce: 05:00');

    await vi.advanceTimersByTimeAsync(300_000);
    fixture.detectChanges();
    expect(
      el.querySelector('[data-testid="cooking-timer-pill"]')?.classList.contains('cooking-timer-pill-finished')
    ).toBe(true);

    httpTesting.verify();
  });

  it('should silently finish overdue timers during reload recovery', async () => {
    vi.useFakeTimers();
    const { el, httpTesting, store } = await setup({
      state: null,
      skipStable: true,
      stored: storedSession({
        timers: { 'step-1': { ...runningTimer('step-1', Date.now() - 30_000), remainingSeconds: 0 } },
      }),
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(store.timers()['step-1'].isFinished).toBe(true);
    expect(store.completedStepIds()).toEqual(['step-1']);
    expect(
      el.querySelector('[data-testid="cooking-timer-pill"]')?.classList.contains('cooking-timer-pill-finished')
    ).toBe(true);

    httpTesting.verify();
  });

  it('should update portions in place on an idle session, keeping progress', async () => {
    vi.useFakeTimers();
    const { el, httpTesting, store } = await setup({
      state: { cookPortions: 4, returnTo: '/recipes' },
      skipStable: true,
      stored: storedSession({ cookPortions: 2, currentStepIndex: 1 }),
    });
    await vi.advanceTimersByTimeAsync(0);

    // The stored session resumes at step 2 with the launched 4 portions (quantities doubled).
    expect(text(el, 'cooking-step-counter')).toBe('Step 2 of 3 · Set eggs');
    const quantities = Array.from(el.querySelectorAll('[data-testid="cooking-step-ingredient-quantity"]')).map(node =>
      node.textContent?.trim()
    );
    expect(quantities).toEqual(['8 pcs']);
    expect(store.cookPortions()).toBe(4);

    httpTesting.verify();
  });

  it('should confirm before replacing another recipe session with active timers', async () => {
    const { el, fixture, httpTesting, navigateByUrlSpy } = await setup({
      state: { cookPortions: 2, returnTo: '/recipes' },
      noRequest: true,
      stored: storedSession({
        activeRecipeId: OTHER_RECIPE_ID,
        timers: { 'step-1': runningTimer('step-1', Date.now() + 300_000) },
      }),
    });

    expect(bodyDialogButton('cooking-session-confirm-accept-button')).not.toBeNull();
    expect(navigateByUrlSpy).not.toHaveBeenCalled();

    bodyDialogButton('cooking-session-confirm-accept-button')?.click();
    await fixture.whenStable();
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
    await fixture.whenStable();

    expect(text(el, 'cooking-step-counter')).toBe('Step 1 of 3 · Simmer sauce');
    expect(el.querySelector('[data-testid="cooking-timer-bar"]')).toBeNull();
    httpTesting.verify();
  });

  it('should keep the loading panel visible behind the confirmation dialog', async () => {
    const { el, httpTesting } = await setup({
      state: { cookPortions: 2 },
      noRequest: true,
      stored: storedSession({
        activeRecipeId: OTHER_RECIPE_ID,
        timers: { 'step-1': runningTimer('step-1', Date.now() + 300_000) },
      }),
    });

    // Until the launch is confirmed the store holds no recipe: the loading panel keeps a
    // blank page from showing behind the dialog.
    expect(el.querySelector('[data-testid="cooking-loading"]')).not.toBeNull();
    expect(bodyDialogButton('cooking-session-confirm-accept-button')).not.toBeNull();

    httpTesting.verify();
  });

  it('should step aside to returnTo when the replace confirmation is cancelled', async () => {
    const { fixture, httpTesting, navigateByUrlSpy } = await setup({
      state: { cookPortions: 2, returnTo: '/meal-plan' },
      noRequest: true,
      stored: storedSession({
        activeRecipeId: OTHER_RECIPE_ID,
        timers: { 'step-1': runningTimer('step-1', Date.now() + 300_000) },
      }),
    });

    bodyDialogButton('cooking-session-confirm-cancel-button')?.click();
    await fixture.whenStable();
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/meal-plan');
    httpTesting.verify();
  });

  it('should confirm before restarting with different portions, resuming the stored session on cancel', async () => {
    const { el, fixture, httpTesting } = await setup({
      state: { cookPortions: 3, returnTo: '/recipes' },
      noRequest: true,
      stored: storedSession({
        cookPortions: 2,
        timers: { 'step-1': runningTimer('step-1', Date.now() + 300_000) },
      }),
    });

    expect(bodyDialogButton('cooking-session-confirm-accept-button')).not.toBeNull();

    bodyDialogButton('cooking-session-confirm-cancel-button')?.click();
    await fixture.whenStable();
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
    await fixture.whenStable();

    // Cancelled: the stored 2-portion session resumes (400 g base quantity, not 600 g).
    const quantities = Array.from(el.querySelectorAll('[data-testid="cooking-step-ingredient-quantity"]')).map(node =>
      node.textContent?.trim()
    );
    expect(quantities).toEqual(['400 g', '10 ml']);
    httpTesting.verify();
  });

  it('should start fresh with the launch portions after confirming a restart', async () => {
    const { el, fixture, httpTesting } = await setup({
      state: { cookPortions: 3, returnTo: '/recipes' },
      noRequest: true,
      stored: storedSession({
        cookPortions: 2,
        timers: { 'step-1': runningTimer('step-1', Date.now() + 300_000) },
      }),
    });

    bodyDialogButton('cooking-session-confirm-accept-button')?.click();
    await fixture.whenStable();
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
    await fixture.whenStable();

    const quantities = Array.from(el.querySelectorAll('[data-testid="cooking-step-ingredient-quantity"]')).map(node =>
      node.textContent?.trim()
    );
    expect(quantities).toEqual(['600 g', '15 ml']);
    expect(el.querySelector('[data-testid="cooking-timer-bar"]')).toBeNull();
    httpTesting.verify();
  });

  it('should exit a 404 error without a discard prompt when resuming a session with active timers', async () => {
    const { el, fixture, httpTesting, navigateByUrlSpy } = await setup({
      state: { returnTo: '/meal-plan' },
      error: { status: 404, statusText: 'Not Found' },
      stored: storedSession({
        timers: { 'step-1': runningTimer('step-1', Date.now() + 300_000) },
      }),
    });

    click(el, 'cooking-error-back-button');
    await fixture.whenStable();

    expect(bodyDialogButton('cooking-session-confirm-accept-button')).toBeNull();
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/recipes');
    expect(window.localStorage.getItem(COOKING_SESSION_STORAGE_KEY)).toBeNull();
    httpTesting.verify();
  });

  it('should exit a transient 503 error without prompting or wiping the stored active session', async () => {
    const { fixture, httpTesting, navigateByUrlSpy } = await setup({
      state: { returnTo: '/meal-plan' },
      error: { status: 503, statusText: 'Service Unavailable' },
      stored: storedSession({
        timers: { 'step-1': runningTimer('step-1', Date.now() + 300_000) },
      }),
    });

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(bodyDialogButton('cooking-session-confirm-accept-button')).toBeNull();
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/meal-plan');
    expect(window.localStorage.getItem(COOKING_SESSION_STORAGE_KEY)).not.toBeNull();
    httpTesting.verify();
  });
});
